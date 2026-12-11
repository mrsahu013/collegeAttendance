/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/semester-data.ts — SUPABASE VERSION.
 *
 * FIREBASE ROLLBACK NOTE:
 *   Firestore `attendance/{id}` -> Postgres `attendance`; the archive copy goes
 *   to `attendance_archive` with snake_case columns (`archived_semester`,
 *   `archived_at`). Firestore batch writes are replaced with batched
 *   PostgREST upserts/deletes. Restore the adminDb() version to roll back.
 */

import { supabaseAdmin } from "@/lib/supabase/server";
import { ApiError } from "@/lib/server/auth";
import { getRows, upsertRow, type Row } from "./db-helpers";
import { semesterOfDoc } from "@/lib/semester";

// Helper function `chunk`.
function chunk<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }
  return out;
}

/** Deletes one completed semester's attendance for a branch; archive is kept. */
export async function deleteBranchSemester(
  branchId: string,
  requested: number,
) {
  const [classRows, sectionRows] = await Promise.all([
    getRows("classes", "branch_id", branchId),
    getRows("sections", "branch_id", branchId),
  ]);

  const classes = classRows.map((row) => ({
    id: String(row.id),
    semester: Number(row.semester ?? 1),
  }));
  const sections = sectionRows.map((row) => ({
    id: String(row.id),
    classId: String(row.class_id ?? ""),
  }));
  const maxSemester = classes.reduce((max, item) => Math.max(max, item.semester), 1);
  if (requested >= maxSemester) {
    throw new ApiError("Only completed (past) semesters can be deleted.", 400);
  }

  const db = supabaseAdmin();
  const sessions: Row[] = [];
  for (const ids of chunk(sections.map((section) => section.id), 30)) {
    // Firestore: where("sectionId", "in", ids) -> Postgres section_id IN (...).
    const { data, error } = await db.from("attendance").select("*").in("section_id", ids);
    if (error) throw new Error(error.message);
    (data ?? []).forEach((row: Row) => {
      if (
        semesterOfDoc(
          {
            sectionId: String(row.section_id ?? ""),
            semester: Number(row.semester ?? 1),
          },
          sections,
          classes,
        ) === requested
      ) {
        sessions.push(row);
      }
    });
  }

  const now = new Date().toISOString();
  for (const session of sessions) {
    const id = String(session.id);
    // FIREBASE ROLLBACK NOTE: original archived the whole Firestore doc then
    // deleted it in one batch. Here the archive row is written first, then the
    // live row is removed in the batched delete below.
    await upsertRow("attendance_archive", {
      id: `${id}_s${requested}`,
      section_id: session.section_id,
      college_id: session.college_id,
      branch_id: session.branch_id,
      class_id: session.class_id,
      semester: Number(session.semester ?? 1),
      archived_semester: requested,
      batch: session.batch,
      date: session.date,
      records: session.records ?? {},
      summary: session.summary ?? {},
      archived_at: now,
    });
  }

  // Two operations per session in the old batch (archive set + delete).
  for (const batch of chunk(sessions.map((session) => String(session.id)), 225)) {
    const { error } = await db.from("attendance").delete().in("id", batch);
    if (error) throw new Error(error.message);
  }

  for (const ids of chunk(sessions.map((session) => String(session.id)), 30)) {
    const { data, error } = await db
      .from("attendance_history")
      .select("id")
      .in("attendance_id", ids);
    if (error) throw new Error(error.message);
    const historyIds = (data ?? []).map((row: Row) => String(row.id));
    if (!historyIds.length) continue;
    const { error: deleteError } = await db
      .from("attendance_history")
      .delete()
      .in("id", historyIds);
    if (deleteError) throw new Error(deleteError.message);
  }

  return { deleted: sessions.length, semester: requested };
}
