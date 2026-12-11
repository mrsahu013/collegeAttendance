/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/classes/promote/route.ts
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import {
  ApiError,
  assertText,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getClass } from "@/lib/server/org";

// FIREBASE ROLLBACK NOTE: Firestore batch() writes were replaced by sequential
// Supabase upserts/deletes. Restore @/lib/firebase/admin to roll back.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Move a class to the next semester and archive the old semester's attendance
 * documents first. Sections, CR assignments and students are untouched.
 */
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    const { classId } = (await request.json()) as Record<string, unknown>;
    const id = assertText(classId, "Class");
    const cls = await getClass(id);

    if (caller.profile.role === "hod" && cls.branchId !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const current = Number(cls.semester ?? 1);
    if (!Number.isInteger(current) || current < 1 || current > 8) {
      throw new ApiError("This class has an invalid semester.");
    }
    if (current >= 8) {
      throw new ApiError("This class is already in the final semester.", 400);
    }

    const db = supabaseAdmin();
    const archivedAt = new Date().toISOString();
    const { data: docs, error: readError } = await db
      .from("attendance")
      .select("*")
      .eq("class_id", id);
    if (readError) throw new Error(readError.message);
    const rows = (docs ?? []) as any[];

    // Firestore batch() -> sequential Supabase upserts (same ids as before).
    for (const row of rows) {
      const { error: archiveError } = await db.from("attendance_archive").upsert({
        id: `${row.id}_s${current}`,
        section_id: row.section_id,
        college_id: row.college_id,
        branch_id: row.branch_id,
        class_id: row.class_id,
        semester: row.semester,
        archived_semester: current,
        batch: row.batch,
        label: row.label,
        date: row.date,
        period_id: row.period_id,
        period_name: row.period_name,
        records: row.records ?? {},
        summary: row.summary ?? {},
        updated_by: row.updated_by,
        updated_by_name: row.updated_by_name,
        archived_at: archivedAt,
      });
      if (archiveError) throw new Error(archiveError.message);
    }

    // Promote starts a clean semester: archive is kept, live marks are removed.
    for (const row of rows) {
      const { error: deleteError } = await db.from("attendance").delete().eq("id", row.id);
      if (deleteError) throw new Error(deleteError.message);
    }

    const { data: sections } = await db.from("sections").select("id").eq("class_id", id);
    for (const section of sections ?? []) {
      for (;;) {
        const { data: history } = await db
          .from("attendance_history")
          .select("id")
          .eq("section_id", String((section as any).id))
          .limit(400);
        if (!history?.length) break;
        const { error: historyError } = await db
          .from("attendance_history")
          .delete()
          .in("id", history.map((doc: any) => String(doc.id)));
        if (historyError) throw new Error(historyError.message);
      }
    }

    const next = current + 1;
    const { error: classError } = await db
      .from("classes")
      .update({
        semester: next,
        year: String(cls.name ?? ""),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (classError) throw new Error(classError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "promoted class",
      target: `${cls.name ?? id} · Sem ${current} → ${next}`,
      category: "structure",
      collegeId: String(cls.collegeId ?? ""),
      branchId: String(cls.branchId ?? ""),
    });

    return NextResponse.json({ ok: true, semester: next, archived: rows.length, deleted: rows.length });
  } catch (error) {
    return handleApiError(error);
  }
}
