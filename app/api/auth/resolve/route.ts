/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/auth/resolve/route.ts
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import { normalizeUsername } from "@/lib/server/auth";

// FIREBASE ROLLBACK NOTE: this used adminDb() on `users` and `usernames`.
// Restore the @/lib/firebase/admin import to return to Firestore lookups.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INVALID = { error: "Invalid username or password." };

/**
 * Accepts either a username / roll number or an email address and returns the
 * internal Firebase Auth email. Passwords are never checked here; that happens
 * in signInWithEmailAndPassword on the client.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string };
    const raw = String(body.username ?? "").trim();
    const isEmail = raw.includes("@");
    const username = normalizeUsername(raw);
    if (!isEmail && !username) {
      return NextResponse.json({ error: "Username is required." }, { status: 400 });
    }

    let email = "";
    const db = supabaseAdmin();
    if (isEmail) {
      // Firestore .where("email","==",...).limit(1) -> Supabase eq + limit.
      const { data } = await db
        .from("users")
        .select("email")
        .eq("email", raw.toLowerCase())
        .limit(1);
      if (!data?.length) return NextResponse.json(INVALID, { status: 404 });
      email = String((data[0] as any).email ?? "");
    } else {
      // Firestore doc lookup by document id -> primary-key lookup on usernames.
      const { data } = await db
        .from("usernames")
        .select("email")
        .eq("username", username)
        .maybeSingle();
      if (!data) return NextResponse.json(INVALID, { status: 404 });
      email = String((data as any).email ?? "");
    }

    if (!email) return NextResponse.json(INVALID, { status: 404 });

    // Profile (role, status, mustChangePassword) is read once by loadProfile()
    // after Firebase Auth succeeds, and the inactive check is re-applied there —
    // avoids a redundant users/ read.
    return NextResponse.json({ email });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Could not resolve this sign-in." },
      { status: 500 },
    );
  }
}
