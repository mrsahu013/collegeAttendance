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
