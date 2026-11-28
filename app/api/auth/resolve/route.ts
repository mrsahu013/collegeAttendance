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
    const userSnap = await adminDb().doc(`users/${usernameData.uid}`).get();
    if (!userSnap.exists) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 404 },
      );
    }

    const profile = userSnap.data() ?? {};
    if (profile.status === "inactive") {
      return NextResponse.json(
        { error: "This account is inactive. Contact your administrator." },
        { status: 403 },
      );
    }

    return NextResponse.json({
      email: usernameData.email,
      role: profile.role,
      mustChangePassword: Boolean(profile.mustChangePassword),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Could not resolve this username." },
      { status: 500 },
    );
  }
}
