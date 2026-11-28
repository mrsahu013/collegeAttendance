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

export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);
    const body = (await request.json()) as Record<string, unknown>;

    const classId = assertText(body.classId, "Class");
    const classDoc = await getClass(classId);
    if (caller.profile.role === "hod" && classDoc.branchId !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const name = assertText(body.name, "Section name", 30);

    const db = adminDb();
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
