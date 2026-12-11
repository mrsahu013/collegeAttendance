/**
 * Developer note: Firebase client/admin utility (auth, Firestore, mapping).
 * File: lib/firebase/admin.ts
 */

/**
 * Server-side Firebase Admin initialization.
 * Uses FIREBASE_SERVICE_ACCOUNT; trusted writes only (API routes).
 */

import { cert, getApps, initializeApp, type App, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// .env files can hold the JSON on one line (Vercel) or with a real multiline
// private key. Both forms are accepted here.
function parseServiceAccount(raw: string): ServiceAccount {
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }

  try {
    return JSON.parse(value) as ServiceAccount;
  } catch {
    let out = "";
    let inString = false;
    let escaped = false;
    for (const char of value) {
      if (inString) {
        if (escaped) {
          out += char;
          escaped = false;
        } else if (char === "\\") {
          out += char;
          escaped = true;
        } else if (char === '"') {
          out += char;
          inString = false;
        } else if (char === "\n") {
          out += "\\n";
        } else if (char !== "\r") {
          out += char;
        }
      } else if (char === '"') {
        inString = true;
        out += char;
      } else {
        out += char;
      }
    }
    return JSON.parse(out) as ServiceAccount;
  }
}

let cachedApp: App | null = null;

// Loader/getter: reads and returns data for `getAdminApp`.
export function getAdminApp(): App {
  if (cachedApp) return cachedApp;
  if (getApps().length) {
    cachedApp = getApps()[0];
    return cachedApp;
  }

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing.");

  cachedApp = initializeApp({
    credential: cert(parseServiceAccount(raw)),
  });
  return cachedApp;
}

// Helper function `adminAuth`.
export const adminAuth = () => getAuth(getAdminApp());
// Helper function `adminDb`.
export const adminDb = () => getFirestore(getAdminApp());
