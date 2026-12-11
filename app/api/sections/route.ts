/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/sections/route.ts
 */

/**
 * Sections API - create/update section with classId + batch.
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
import { getClass } from "@/lib/server/org";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);
    const body = (await request.json()) as Record<string, unknown>;

    const name = assertText(body.name, "Section name", 30);
    const db = adminDb();

    let classId = String(body.classId ?? "").trim();
    let classDoc;
    if (classId) {
      classDoc = await getClass(classId);
      if (caller.profile.role === "hod" && classDoc.branchId !== caller.profile.branchId) {
        throw new ApiError("That class is outside your department.", 403);
      }
    } else {
      // No class creation needed: auto-create a class on HOD's branch for this section.
      const branchId = caller.profile.role === "hod" ? (caller.profile.branchId ?? "") : String(body.branchId ?? caller.profile.branchId ?? "");
      if (!branchId) throw new ApiError("Your account has no branch.");
      const branchSnap = await db.doc(`branches/${branchId}`).get();
      if (!branchSnap.exists) throw new ApiError("Branch not found.", 404);
      const branch = branchSnap.data() ?? {};
      if (caller.profile.role === "hod" && branchId !== caller.profile.branchId) throw new ApiError("That branch is outside your department.", 403);
      const semester = Number.isInteger(Number(body.semester)) ? Number(body.semester) : 1;
      const newClass = await db.collection("classes").add({
        collegeId: String(branch.collegeId ?? ""),
        branchId,
        name,
        year: name,
        semester,
        status: "active",
        createdAt: new Date(),
        createdBy: caller.uid,
      });
      classId = newClass.id;
      classDoc = { id: newClass.id, collegeId: String(branch.collegeId ?? ""), branchId, name, semester };
    }

    const ref = await db.collection("sections").add({
      collegeId: classDoc.collegeId,
      branchId: classDoc.branchId,
      classId,
      name,
      tgUids: [],
      crUids: [],
      studentUids: [],
      studentCount: 0,
      status: "active",
      createdAt: new Date(),
      createdBy: caller.uid,
    });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created section",
      target: `${classDoc.name} · Section ${name}`,
      collegeId: String(classDoc.collegeId),
      branchId: String(classDoc.branchId),
    });

    return NextResponse.json({ ok: true, sectionId: ref.id });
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

    const db = adminDb();
    const sectionRef = db.collection("sections").doc(sectionId);
    const sectionDoc = await sectionRef.get();
    if (!sectionDoc.exists) throw new ApiError("Section not found.", 404);

    const section = sectionDoc.data() as { name?: string; collegeId?: string; branchId?: string; studentCount?: number; };
    // Verify HOD owns this section's branch
    if (caller.profile.role === "hod" && section.branchId !== caller.profile.branchId) {
      throw new ApiError("That section is outside your department.", 403);
    }

    if (Number(section.studentCount ?? 0) > 0)
      throw new ApiError("Remove this section's students first.", 409);

    await sectionRef.delete();

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted section",
      target: section.name ?? "unknown",
      collegeId: String(section.collegeId),
      branchId: String(section.branchId),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
