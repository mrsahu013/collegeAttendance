/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/attendance/semester/route.ts
 */

/**
 * Semester live-data delete (archive is kept).
 * Distinct from /api/attendance/archive which deletes ARCHIVED docs.
 */

import { NextResponse } from "next/server";

import {
  ApiError,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { deleteBranchSemester } from "@/lib/server/semester-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Mutation helper: `DELETE` performs a write/change.
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);
    const body = (await request.json()) as { semester?: number; confirm?: string };
    const semester = Number(body.semester);
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError("Select a valid semester.");
    }
    if (body.confirm !== `DELETE SEMESTER ${semester}`) {
      throw new ApiError(`Type "DELETE SEMESTER ${semester}" to confirm.`);
    }
    const branchId = caller.profile.branchId ?? "";
    if (!branchId) throw new ApiError("Your account has no branch.");

    const result = await deleteBranchSemester(branchId, semester);
    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted semester attendance",
      target: `Semester ${semester} · ${result.deleted} sessions`,
      category: "structure",
      collegeId: caller.profile.collegeId,
      branchId,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
