/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/account/password/route.ts
 */

/**
 * Password change endpoint used by Settings and Change-password pages.
 */

import { NextResponse } from "next/server";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import {
  assertPassword,
  handleApiError,
  requireUser,
} from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as { password?: string };
    const password = String(body.password ?? "");
    assertPassword(password); // mandatory

    await adminAuth().updateUser(caller.uid, { password });
    await adminDb().doc(`users/${caller.uid}`).update({
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
