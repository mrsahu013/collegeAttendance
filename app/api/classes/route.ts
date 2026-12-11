/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/classes/route.ts
 */

/**
 * Classes API - create/update class with semester.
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
import { getBranch } from "@/lib/server/org";

// FIREBASE ROLLBACK NOTE: replaced adminDb() Firestore writes with
// supabaseAdmin() snake_case row writes. Restore @/lib/firebase/admin to roll back.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);
    const body = (await request.json()) as Record<string, unknown>;

    const branchId =
      caller.profile.role === "hod"
        ? caller.profile.branchId ?? ""
        : assertText(body.branchId, "Branch");
    if (!branchId) throw new ApiError("Your HOD account has no branch.");

    const branch = await getBranch(branchId);
    if (caller.profile.role === "hod" && branch.id !== caller.profile.branchId) {
      throw new ApiError("That branch is outside your department.", 403);
    }

    const name = assertText(body.name, "Class name", 80);
    const semester = Number(body.semester);
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError("Semester must be between 1 and 8.");
    }

    const db = supabaseAdmin();
    // Firestore `.add()` -> explicit uuid; classes table has no status/created_by.
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const { error: insertError } = await db.from("classes").upsert({
      id,
      college_id: String(branch.collegeId ?? ""),
      branch_id: branchId,
      name,
      year: name,
      semester,
      created_at: now,
      updated_at: now,
    });
    if (insertError) throw new Error(insertError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created class",
      target: `${branch.name} · ${name}`,
      collegeId: String(branch.collegeId),
      branchId,
    });

    return NextResponse.json({ ok: true, classId: id });
  } catch (error) {
    return handleApiError(error);
  }
}

// Mutation helper: `DELETE` performs a write/change.
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    const { classId } = await request.json();
    if (!classId) throw new ApiError("Class ID is required.", 400);

    const db = supabaseAdmin();
    const { data: classDoc } = await db
      .from("classes")
      .select("*")
      .eq("id", classId)
      .maybeSingle();
    if (!classDoc) throw new ApiError("Class not found.", 404);

    const cls = classDoc as any;
    // Verify HOD owns this class's branch
    if (caller.profile.role === "hod" && cls.branch_id !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const { data: used } = await db
      .from("sections")
      .select("id")
      .eq("class_id", classId)
      .limit(1);
    if (used?.length) throw new ApiError("Delete this class's sections first.", 409);

    const { error: deleteError } = await db.from("classes").delete().eq("id", classId);
    if (deleteError) throw new Error(deleteError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted class",
      target: String(cls.name ?? "unknown"),
      collegeId: String(cls.college_id ?? ""),
      branchId: String(cls.branch_id ?? ""),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

// HTTP handler `PATCH` for this route.
export async function PATCH(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);
    const body = (await request.json()) as Record<string, unknown>;

    const classId = assertText(body.classId, "Class ID", 200);
    const db = supabaseAdmin();
    const { data: classDoc } = await db
      .from("classes")
      .select("*")
      .eq("id", classId)
      .maybeSingle();
    if (!classDoc) throw new ApiError("Class not found.", 404);

    const cls = classDoc as any;
    if (caller.profile.role === "hod" && cls.branch_id !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const name = assertText(body.name, "Class name", 80);
    const semester = Number(body.semester);
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError("Semester must be between 1 and 8.");
    }

    const { error: updateError } = await db
      .from("classes")
      .update({
        name,
        semester,
        year: name,
        updated_at: new Date().toISOString(),
      })
      .eq("id", classId);
    if (updateError) throw new Error(updateError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated class",
      target: name,
      collegeId: String(cls.college_id ?? ""),
      branchId: String(cls.branch_id ?? ""),
    });

    return NextResponse.json({ ok: true, classId });
  } catch (error) {
    return handleApiError(error);
  }
}