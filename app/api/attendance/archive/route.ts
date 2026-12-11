/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/attendance/archive/route.ts
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import {
  ApiError,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getSection } from "@/lib/server/org";

// FIREBASE ROLLBACK NOTE: the old route queried Firestore `attendance_archive`
// with adminDb(). To restore, reinstate the firebase-admin imports and Query type.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only archive access for HOD/Admin. Firestore rules deny direct browser
 * reads of attendance_archive, so the Admin SDK serves it here with branch
 * scoping for HODs.
 */
export async function GET(request: Request) {
  try {
    // Step 1: only admin/hod; HOD is limited to their own branch below.
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    // Admin sees everything; HOD gets a branch filter (snake_case column).
    const branchId = caller.profile.role === "hod" ? caller.profile.branchId : undefined;
    const db = supabaseAdmin();
    let query: any = db.from("attendance_archive").select("*");
    if (branchId) query = query.eq("branch_id", branchId);

    // Cap results so the page stays fast; 600 archive docs is plenty.
    const { data: rows, error } = await query.limit(600);
    if (error) throw new Error(error.message);

    // Map snake_case rows back to the camelCase docs the HOD page consumes,
    // including the ISO archivedAt string the Firestore version returned.
    const docs: Array<Record<string, unknown> & { id: string }> = (rows ?? []).map((row: any) => ({
      id: String(row.id),
      sectionId: row.section_id,
      collegeId: row.college_id,
      branchId: row.branch_id,
      classId: row.class_id,
      semester: Number(row.semester ?? 1),
      archivedSemester: Number(row.archived_semester ?? row.semester ?? 1),
      batch: row.batch,
      label: row.label,
      date: row.date ? String(row.date).slice(0, 10) : "",
      periodId: row.period_id,
      periodName: row.period_name,
      records: row.records ?? {},
      summary: row.summary ?? {},
      updatedBy: row.updated_by,
      updatedByName: row.updated_by_name,
      archivedAt: row.archived_at ? new Date(row.archived_at).toISOString() : null,
    }));

    // Newest archive first, then by date for stable ordering.
    docs.sort((a, b) => {
      const aTime = Number((a.archivedAt as { seconds?: number } | undefined)?.seconds ?? 0);
      const bTime = Number((b.archivedAt as { seconds?: number } | undefined)?.seconds ?? 0);
      if (bTime !== aTime) return bTime - aTime;
      return String(b.date ?? "").localeCompare(String(a.date ?? ""));
    });

    return NextResponse.json({ ok: true, docs });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Permanently delete one archived semester group (semester + section) from
 * the server. HOD is restricted to their own branch.
 */
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    // Step 1: validate target (semester 1-8 + section id).
    const body = (await request.json()) as { semester?: number; sectionId?: string };
    const semester = Number(body.semester);
    const sectionId = String(body.sectionId ?? "").trim();
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError("Select a valid semester.", 400);
    }
    if (!sectionId) throw new ApiError("Section is required.", 400);

    // Step 2: verify the section belongs to the HOD's branch (server-side!).
    const section = await getSection(sectionId);
    const branchId = String(section.branchId ?? "");
    if (caller.profile.role === "hod" && branchId !== caller.profile.branchId) {
      throw new ApiError("That archive is outside your branch.", 403);
    }

    // Step 3: collect all archived rows for this section, then filter by semester.
    const db = supabaseAdmin();
    const { data: rows, error: readError } = await db
      .from("attendance_archive")
      .select("id, archived_semester, semester")
      .eq("section_id", sectionId);
    if (readError) throw new Error(readError.message);
    const ids = (rows ?? [])
      .filter((row: any) => Number(row.archived_semester ?? row.semester ?? 0) === semester)
      .map((row: any) => String(row.id));

    // Step 4: Firestore batch() -> chunked Supabase deletes (400 per request).
    for (let index = 0; index < ids.length; index += 400) {
      const { error: deleteError } = await db
        .from("attendance_archive")
        .delete()
        .in("id", ids.slice(index, index + 400));
      if (deleteError) throw new Error(deleteError.message);
    }

    if (ids.length) {
      await logActivity({
        actorUid: caller.uid,
        actorName: caller.profile.name,
        role: caller.profile.role,
        action: "deleted archived attendance",
        target: `Sem ${semester} · ${String(section.name ?? sectionId)} · ${ids.length} sessions`,
        category: "attendance",
        collegeId: String(section.collegeId ?? caller.profile.collegeId ?? ""),
        branchId,
      });
    }

    return NextResponse.json({ ok: true, deleted: ids.length });
  } catch (error) {
    return handleApiError(error);
  }
}
