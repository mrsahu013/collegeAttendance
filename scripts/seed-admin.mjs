import fs from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { cert } from "firebase-admin/app";

function parseServiceAccount(raw) {
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }

  let parsed;
  try {
    parsed = JSON.parse(value);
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
    parsed = JSON.parse(out);
  }

  return parsed;
}

function loadServiceAccount() {
  const raw = fs.readFileSync(".env.local", "utf8");
  const match = raw.match(/FIREBASE_SERVICE_ACCOUNT\s*=\s*/);
  if (!match) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing in .env.local");
  const rest = raw.slice(match.index + match[0].length);
  const start = rest.indexOf("{");
  const end = rest.indexOf("\nNEXT_PUBLIC_");
  const json = rest.slice(start, end === -1 ? undefined : end).trim();
  return parseServiceAccount(json);
}

const email = process.env.SAHU_ADMIN_EMAIL ?? "admin@sahu.invalid";
const password = process.env.SAHU_ADMIN_PASSWORD ?? "Admin@2026";
const name = process.env.SAHU_ADMIN_NAME ?? "Super Admin";

const app = initializeApp({ credential: cert(loadServiceAccount()) });
const auth = getAuth(app);
const db = getFirestore(app);

let uid;
try {
  const user = await auth.createUser({ email, password, displayName: name });
  uid = user.uid;
} catch (error) {
  const code = error?.code ?? "";
  if (code !== "auth/email-already-exists") throw error;
  const user = await auth.getUserByEmail(email);
  uid = user.uid;
}

const now = new Date();
await db.doc(`users/${uid}`).set({
  uid,
  name,
  username: "admin",
  role: "admin",
  email,
  status: "active",
  mustChangePassword: false,
  createdAt: now,
  updatedAt: now,
});
await db.doc("usernames/admin").set({
  uid,
  email,
  role: "admin",
  createdAt: now,
});

console.log(`Super admin ready: ${email} / ${password} (uid ${uid})`);
process.exit(0);
