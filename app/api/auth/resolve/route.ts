import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import { normalizeUsername } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string };
    const username = normalizeUsername(body.username);
    if (!username) {
      return NextResponse.json({ error: "Username is required." }, { status: 400 });
    }

    const usernameSnap = await adminDb().doc(`usernames/${username}`).get();
    if (!usernameSnap.exists) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 404 },
      );
    }

    const usernameData = usernameSnap.data() ?? {};
    const email = String(usernameData.email ?? "");
    if (!email) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 404 },
      );
    }

    // Only resolve email here. Profile (role, status, mustChangePassword)
    // is read once by loadProfile() after Firebase Auth succeeds, and the
    // inactive check is re-applied there — avoids a redundant users/ read.
    return NextResponse.json({ email });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Could not resolve this username." },
      { status: 500 },
    );
  }
}
