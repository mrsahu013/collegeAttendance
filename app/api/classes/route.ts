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
