/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/auth/login/route.ts
 */

import { NextResponse } from "next/server";

import { handleApiError, logActivity, requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleLabel: Record<string, string> = {
  admin: "Super Admin",
  hod: "HOD",
  tg: "TG",
  cr: "CR",
  student: "Student",
};

/**
 * Records a successful sign-in in the user-activity feed.
 * Called by the client after Firebase Auth succeeds; the ID token proves
 * the identity, so the client cannot forge another user's login.
 */
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const profile = caller.profile;
    const target =
      profile.branchName ||
      profile.collegeName ||
      (profile.role === "admin" ? "the platform" : roleLabel[profile.role] || "the platform");

    await logActivity({
      actorUid: caller.uid,
      actorName: profile.name,
      role: profile.role,
      action: "signed in to",
      target,
      category: "user",
      collegeId: profile.collegeId,
      branchId: profile.branchId,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
