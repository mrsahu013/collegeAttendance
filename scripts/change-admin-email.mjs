import fs from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function parseServiceAccount(raw) {
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return JSON.parse(value);
}

function loadServiceAccount() {
  const raw = fs.readFileSync(".env.local", "utf8");
  const match = raw.match(/FIREBASE_SERVICE_ACCOUNT\s*=\s*/);
  if (!match) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing in .env.local");
  const rest = raw.slice(match.index + match[0].length);
  const start = rest.indexOf("{");
  const end = rest.indexOf("\nNEXT_PUBLIC_");
  return parseServiceAccount(rest.slice(start, end === -1 ? undefined : end).trim());
}

const newEmail = String(process.env.NEW_ADMIN_EMAIL ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
  throw new Error("Set NEW_ADMIN_EMAIL to a valid email, e.g. NEW_ADMIN_EMAIL=admin@sirt.in");
}

const app = initializeApp({ credential: cert(loadServiceAccount()) });
const auth = getAuth(app);
const db = getFirestore(app);

// The username stays "admin"; only the email behind it changes.
const usernameSnap = await db.doc("usernames/admin").get();
if (!usernameSnap.exists) throw new Error("Admin username record not found.");
const uid = String(usernameSnap.data().uid ?? "");
if (!uid) throw new Error("Admin uid missing from usernames/admin.");

try {
  const clash = await auth.getUserByEmail(newEmail);
  if (clash.uid !== uid) {
    throw new Error(`${newEmail} is already used by another account (${clash.uid}).`);
  }
} catch (error) {
  if (!String(error?.code ?? "").includes("user-not-found")) throw error;
}

await auth.updateUser(uid, { email: newEmail });
await db.doc(`users/${uid}`).update({ email: newEmail, updatedAt: new Date() });
await db.doc("usernames/admin").update({ email: newEmail });

await db.collection("activity_logs").add({
  actorUid: uid,
  actorName: "System",
  role: "admin",
  action: "changed admin email",
  target: newEmail,
  category: "user",
  createdAt: new Date(),
});

console.log(`Super Admin email updated to ${newEmail} (uid ${uid}). Username is still "admin".`);
console.log("Also update SAHU_ADMIN_EMAIL in .env.local so future seed runs use the new email.");
process.exit(0);

// cd "/home/mojihike/Desktop/2nd year project/attendance/my-app"
// NEW_ADMIN_EMAIL=admin@sirt.in npm run admin:email