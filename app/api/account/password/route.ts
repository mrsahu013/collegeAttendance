/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/account/password/route.ts
 */

/**
 * Password change endpoint used by Settings and Change-password pages.
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import {
  assertPassword,
  handleApiError,
  requireUser,
} from "@/lib/server/auth";

// FIREBASE ROLLBACK NOTE: the old version used adminAuth().updateUser() and
// adminDb().doc(`users/${uid}`).update(). Restore @/lib/firebase/admin imports
// (and lib/server/*.ts) to roll this endpoint back to Firebase Auth/Firestore.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as { password?: string };
    const password = String(body.password ?? "");
    assertPassword(password); // mandatory

    // Supabase Auth admin replaces Firebase Admin's updateUser().
    const db = supabaseAdmin();
    const { error: authError } = await db.auth.admin.updateUserById(
      caller.uid,
      { password } as any,
    );
    if (authError) throw new Error(authError.message);

    // Firestore merge-update -> Supabase UPDATE (snake_case columns).
    // passwordChangedAt has no column in supabase/schema.sql; updated_at carries it.
    const { error: profileError } = await db
      .from("users")
      .update({
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq("uid", caller.uid);
    if (profileError) throw new Error(profileError.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
