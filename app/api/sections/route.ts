/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/sections/route.ts
 */

/**
 * Sections API - create/update section with classId + batch.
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

// FIREBASE ROLLBACK NOTE: Firestore doc/collection writes were replaced by
// supabaseAdmin() snake_case rows. Restore @/lib/firebase/admin to roll back.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);
    const body = (await request.json()) as Record<string, unknown>;

    const name = assertText(body.name, "Section name", 30);
    const db = supabaseAdmin();
    const now = new Date().toISOString();

    let classId = String(body.classId ?? "").trim();
    let classDoc: any;
    if (classId) {
      classDoc = await getClass(classId);
      if (caller.profile.role === "hod" && classDoc.branchId !== caller.profile.branchId) {
        throw new ApiError("That class is outside your department.", 403);
      }
    } else {
      // No class creation needed: auto-create a class on HOD's branch for this section.
      const branchId = caller.profile.role === "hod" ? (caller.profile.branchId ?? "") : String(body.branchId ?? caller.profile.branchId ?? "");
      if (!branchId) throw new ApiError("Your account has no branch.");
      const { data: branchSnap } = await db
        .from("branches")
        .select("*")
        .eq("id", branchId)
        .maybeSingle();
      if (!branchSnap) throw new ApiError("Branch not found.", 404);
      const branch = branchSnap as any;
      if (caller.profile.role === "hod" && branchId !== caller.profile.branchId) throw new ApiError("That branch is outside your department.", 403);
      const semester = Number.isInteger(Number(body.semester)) ? Number(body.semester) : 1;
      const newClassId = crypto.randomUUID();
      const { error: classError } = await db.from("classes").upsert({
        id: newClassId,
        college_id: String(branch.college_id ?? ""),
        branch_id: branchId,
        name,
        year: name,
        semester,
        created_at: now,
        updated_at: now,
      });
      if (classError) throw new Error(classError.message);
      classId = newClassId;
      classDoc = { id: newClassId, collegeId: String(branch.college_id ?? ""), branchId, name, semester };
    }

    // sections table has no student_uids/student_count/status/created_by columns;
    // tg_uids/cr_uids map to the array columns in supabase/schema.sql.
    const sectionId = crypto.randomUUID();
    const { error: sectionError } = await db.from("sections").upsert({
      id: sectionId,
      college_id: classDoc.collegeId,
      branch_id: classDoc.branchId,
      class_id: classId,
      name,
      tg_uids: [],
      cr_uids: [],
      created_at: now,
      updated_at: now,
    });
    if (sectionError) throw new Error(sectionError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created section",
      target: `${classDoc.name} · Section ${name}`,
      collegeId: String(classDoc.collegeId),
      branchId: String(classDoc.branchId),
    });

    return NextResponse.json({ ok: true, sectionId });
  } catch (error) {
    return handleApiError(error);
  }
}

// Mutation helper: `DELETE` performs a write/change.
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    const { sectionId } = await request.json();
    if (!sectionId) throw new ApiError("Section ID is required.", 400);

    const db = supabaseAdmin();
    const { data: sectionDoc } = await db
      .from("sections")
      .select("*")
      .eq("id", sectionId)
      .maybeSingle();
    if (!sectionDoc) throw new ApiError("Section not found.", 404);

    const section = sectionDoc as any;
    // Verify HOD owns this section's branch
    if (caller.profile.role === "hod" && section.branch_id !== caller.profile.branchId) {
      throw new ApiError("That section is outside your department.", 403);
    }

    // No student_count column: count the students rows instead (same guard).
    const { count } = await db
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("section_id", sectionId);
    if (Number(count ?? 0) > 0)
      throw new ApiError("Remove this section's students first.", 409);

    const { error: deleteError } = await db.from("sections").delete().eq("id", sectionId);
    if (deleteError) throw new Error(deleteError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted section",
      target: String(section.name ?? "unknown"),
      collegeId: String(section.college_id ?? ""),
      branchId: String(section.branch_id ?? ""),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
