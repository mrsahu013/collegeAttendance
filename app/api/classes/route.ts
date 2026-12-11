/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/classes/route.ts
 */

/**
 * Classes API - create/update class with semester.
 */

import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  assertText,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getBranch } from "@/lib/server/org";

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

    const db = adminDb();
    const ref = await db.collection("classes").add({
      collegeId: branch.collegeId,
      branchId,
      name,
      year: name,
      semester,
      status: "active",
      createdAt: new Date(),
      createdBy: caller.uid,
    });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created class",
      target: `${branch.name} · ${name}`,
      collegeId: String(branch.collegeId),
      branchId,
    });

    return NextResponse.json({ ok: true, classId: ref.id });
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

    const db = adminDb();
    const classRef = db.collection("classes").doc(classId);
    const classDoc = await classRef.get();
    if (!classDoc.exists) throw new ApiError("Class not found.", 404);

    const cls = classDoc.data() as { name?: string; collegeId?: string; branchId?: string; };
    // Verify HOD owns this class's branch
    if (caller.profile.role === "hod" && cls.branchId !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const used = await db.collection("sections").where("classId", "==", classId).limit(1).get();
    if (!used.empty) throw new ApiError("Delete this class's sections first.", 409);

    await classRef.delete();

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted class",
      target: cls.name ?? "unknown",
      collegeId: String(cls.collegeId),
      branchId: String(cls.branchId),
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
    const db = adminDb();
    const classRef = db.collection("classes").doc(classId);
    const classDoc = await classRef.get();
    if (!classDoc.exists) throw new ApiError("Class not found.", 404);

    const cls = classDoc.data() as { name?: string; branchId?: string; collegeId?: string; semester?: number; };
    if (caller.profile.role === "hod" && cls.branchId !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const name = assertText(body.name, "Class name", 80);
    const semester = Number(body.semester);
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError("Semester must be between 1 and 8.");
    }

    await classRef.update({ name, semester, year: name, updatedAt: new Date() });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated class",
      target: name,
      collegeId: String(cls.collegeId ?? ""),
      branchId: String(cls.branchId ?? ""),
    });

    return NextResponse.json({ ok: true, classId });
  } catch (error) {
    return handleApiError(error);
  }
}