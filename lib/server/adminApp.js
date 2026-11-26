// lib/server/adminApp.js
// Server-only helpers. Never import this from a client component.
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getDatabase } from "firebase-admin/database";

export function getFirebaseAdmin() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing.");
    initializeApp({
      credential: cert(JSON.parse(raw)),
      databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    });
  }
  return { auth: getAuth(), db: getDatabase() };
}

export const masterAdminEmail = () =>
  (process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL || "").toLowerCase();

export const isAdminEmail = (email) =>
  !!email && String(email).toLowerCase() === masterAdminEmail();

const httpError = (message, status) =>
  Object.assign(new Error(message), { status });

// Verifies the caller's Firebase ID token and resolves their role.
export async function readCaller(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw httpError("Not signed in.", 401);

  const { auth, db } = getFirebaseAdmin();
  let decoded;
  try {
    decoded = await auth.verifyIdToken(token);
  } catch {
    throw httpError("Your session expired. Log in again.", 401);
  }

  if (isAdminEmail(decoded.email)) {
    return { uid: decoded.uid, email: decoded.email, role: "admin", staff: null };
  }

  const snap = await db.ref(`staff/${decoded.uid}`).get();
  if (!snap.exists()) {
    throw httpError("This account has no staff access.", 403);
  }

  const staff = snap.val();
  if (staff.active === false) throw httpError("This account is disabled.", 403);
  if (staff.role !== "hod" && staff.role !== "tg") {
    throw httpError("Unknown role.", 403);
  }

  return { uid: decoded.uid, email: decoded.email, role: staff.role, staff };
}

export const errorResponse = (err) => {
  const status = err?.status || 500;
  if (status >= 500) console.error(err);
  return Response.json(
    { error: err?.message || "Something went wrong." },
    { status },
  );
};
