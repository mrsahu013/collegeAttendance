/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/auth.ts
 */

/**
 * Server-side auth guards.
 * requireUser() verifies the ID token; requireRole() restricts roles.
 * Used at the top of every protected API route.
 */

import { NextResponse } from "next/server";
import type { DocumentData } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { inferActivityCategory } from "@/lib/activity";
import type { ActivityCategory, Role, UserProfile } from "@/lib/types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Event handler: responds to UI action `handleApiError`.
export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  const message =
    error instanceof Error ? error.message : "Something went wrong. Try again.";
  return NextResponse.json({ error: message }, { status: 500 });
}

// Helper function `normalizeUsername`.
export function normalizeUsername(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

// Boolean check used for conditional logic: `isValidUsername`.
export function isValidUsername(username: string) {
  return /^[a-z0-9][a-z0-9._-]{1,29}$/.test(username);
}

// Helper function `loginEmailFor`.
export function loginEmailFor(username: string) {
  const domain = (process.env.LOGIN_EMAIL_DOMAIN ?? "sahu.invalid").trim().replace(/^@/, "");
  return `${username}@${domain}`;
}

// Helper function `assertPassword`.
export function assertPassword(password: string) {
  if (password.length < 6) {
    throw new ApiError("Password must be at least 6 characters.");
  }
  if (password.length > 128) {
    throw new ApiError("Password is too long.");
  }
}

// Helper function `assertText`.
export function assertText(value: unknown, label: string, max = 120) {
  const text = String(value ?? "").trim();
  if (!text) throw new ApiError(`${label} is required.`);
  if (text.length > max) throw new ApiError(`${label} is too long.`);
  return text;
}

// Helper function `requireUser`.
export async function requireUser(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    throw new ApiError("Sign in required.", 401);
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) throw new ApiError("Sign in required.", 401);

  let uid: string;
  try {
    const decoded = await adminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    throw new ApiError("Your session expired. Sign in again.", 401);
  }

  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) throw new ApiError("Account profile not found.", 403);

  const data = snap.data() as DocumentData;
  if (data.status === "inactive") {
    throw new ApiError("This account is inactive. Contact your administrator.", 403);
  }

  const profile = { uid, ...data } as UserProfile;
  return { uid, profile };
}

// Helper function `requireRole`.
export function requireRole(profile: UserProfile, roles: Role[]) {
  if (!roles.includes(profile.role)) {
    throw new ApiError("You do not have permission for this action.", 403);
  }
}

// Helper function `logActivity`.
export async function logActivity(input: {
  actorUid: string;
  actorName: string;
  role: Role;
  action: string;
  target: string;
  category?: ActivityCategory;
  collegeId?: string;
  branchId?: string;
}) {
  const db = adminDb();
  const entry = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  );
  await db.collection("activity_logs").add({
    ...entry,
    category: input.category ?? inferActivityCategory(input.action),
    createdAt: new Date(),
  });
}
