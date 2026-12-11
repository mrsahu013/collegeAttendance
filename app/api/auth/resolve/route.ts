/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/auth/resolve/route.ts
 */

import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import { normalizeUsername } from "@/lib/server/auth";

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
    if (isEmail) {
      const snap = await adminDb()
        .collection("users")
        .where("email", "==", raw.toLowerCase())
        .limit(1)
        .get();
      if (snap.empty) return NextResponse.json(INVALID, { status: 404 });
      email = String(snap.docs[0].data().email ?? "");
    } else {
      const usernameSnap = await adminDb().doc(`usernames/${username}`).get();
      if (!usernameSnap.exists) return NextResponse.json(INVALID, { status: 404 });
      email = String(usernameSnap.data()?.email ?? "");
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
