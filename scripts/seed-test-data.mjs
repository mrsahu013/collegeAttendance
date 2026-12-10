/**
 * Seed role/semester test data through the real API routes so every derived
 * document (username mapping, counters, assignments, section counters) stays
 * consistent. Run with: node scripts/seed-test-data.mjs
 */
import fs from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const text = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const env = (name) => {
  const m = new RegExp(`^${name}\\s*=\\s*(.*)$`, "m").exec(text);
  return m ? m[1].replace(/^["']|["']$/g, "").trim() : "";
};
const API_KEY = env("NEXT_PUBLIC_FIREBASE_API_KEY");
const DOMAIN = env("LOGIN_EMAIL_DOMAIN") || "sirt.in";
const ADMIN_EMAIL = env("SAHU_ADMIN_EMAIL") || `admin@${DOMAIN}`;
const ADMIN_PASSWORD = env("SAHU_ADMIN_PASSWORD") || "Admin@2026";
const TEST_PASSWORD = "Test@2026";
const CSIT_HOD_PASSWORD = "0133h02001";
const BASE = process.env.SEED_BASE_URL ?? "https://markstudent.vercel.app";

const saMatch = /FIREBASE_SERVICE_ACCOUNT\s*=\s*(\{[\s\S]*?\})(?=\s*NEXT_PUBLIC_|$)/.exec(text);
if (!saMatch || !API_KEY) throw new Error("Missing Firebase config in .env.local");
let raw = saMatch[1]
  .replace(/(-----BEGIN PRIVATE KEY-----)([\s\S]*?)(-----END PRIVATE KEY-----)/, (_m, a, key, c) =>
    a + key.replace(/\r?\n/g, "\\n") + c,
  )
  .replace(/\r?\n/g, "");
initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();

async function api(path, method, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path}: ${data.error ?? res.status}`);
  return data;
}

async function signIn(usernameOrEmail, password) {
  const email = usernameOrEmail.includes("@")
    ? usernameOrEmail
    : `${usernameOrEmail.toLowerCase()}@${DOMAIN}`;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const data = await res.json();
  if (!res.ok) return null;
  return data.idToken;
}

const summary = { created: [], errors: [] };
async function attempt(label, fn) {
  try {
    const result = await fn();
    summary.created.push(label);
    return result;
  } catch (error) {
    summary.errors.push(`${label}: ${error.message}`);
    return null;
  }
}

const adminToken = await signIn(ADMIN_EMAIL, ADMIN_PASSWORD);
if (!adminToken) throw new Error("Could not sign in as admin.");

const collegeSnap = await db.collection("colleges").limit(1).get();
if (collegeSnap.empty) throw new Error("No college found.");
const collegeId = collegeSnap.docs[0].id;

let csitHodToken = await signIn("0133h02001", CSIT_HOD_PASSWORD);
if (!csitHodToken) {
  const hodSnap = await db.collection("users").where("username", "==", "0133h02001").limit(1).get();
  if (hodSnap.empty) throw new Error("No HOD account found to reset.");
  const hod = hodSnap.docs[0];
  await api("/api/accounts", "PATCH", { uid: hod.id, password: CSIT_HOD_PASSWORD }, adminToken);
  csitHodToken = await signIn("0133h02001", CSIT_HOD_PASSWORD);
}
if (!csitHodToken) throw new Error("Could not sign in as CSIT HOD.");

async function seedBranch(hodToken, configs) {
  for (const config of configs) {
    const cls = await attempt(`${config.label} class`, () =>
      api("/api/classes", "POST", { name: config.className, semester: config.semester }, hodToken),
    );
    if (!cls) continue;
    const sec = await attempt(`${config.label} section`, () =>
      api("/api/sections", "POST", { name: config.sectionName, classId: cls.classId }, hodToken),
    );
    if (!sec) continue;
    const sectionId = sec.sectionId;

    await attempt(`${config.label} TG`, () =>
      api(
        "/api/accounts",
        "POST",
        {
          role: "tg",
          name: `Test TG ${config.label}`,
          username: config.tgUsername,
          password: TEST_PASSWORD,
          sectionIds: [sectionId],
          batch: config.batch,
        },
        hodToken,
      ),
    );
    await attempt(`${config.label} CR`, () =>
      api(
        "/api/accounts",
        "POST",
        {
          role: "cr",
          name: `Test CR ${config.label}`,
          username: config.crUsername,
          password: TEST_PASSWORD,
          sectionId,
          rollNumber: `${config.code}R00`,
          batch: config.batch,
        },
        hodToken,
      ),
    );
    for (let i = 1; i <= 4; i += 1) {
      await attempt(`${config.label} student ${i}`, () =>
        api(
          "/api/accounts",
          "POST",
          {
            role: "student",
            name: `Test Student ${config.label} ${i}`,
            rollNumber: `${config.code}R0${i}`,
            sectionId,
            batch: config.batch,
          },
          hodToken,
        ),
      );
    }
  }
}

await seedBranch(csitHodToken, [
  { label: "CS-S1", className: "F", sectionName: "A", semester: 1, batch: "2026", code: "T1A", tgUsername: "tgt1a01", crUsername: "crt1a01" },
  { label: "CS-S2", className: "G", sectionName: "B", semester: 2, batch: "2025", code: "T2B", tgUsername: "tgt2b01", crUsername: "crt2b01" },
  { label: "CS-S4", className: "H", sectionName: "C", semester: 4, batch: "2024", code: "T4C", tgUsername: "tgt4c01", crUsername: "crt4c01" },
]);

let eceBranchSnap = await db.collection("branches").where("code", "==", "ECE").limit(1).get();
let eceBranchId = eceBranchSnap.empty ? null : eceBranchSnap.docs[0].id;
if (!eceBranchId) {
  const branch = await attempt("ECE branch", () =>
    api("/api/branches", "POST", { collegeId, name: "Electronics and Communication", code: "ECE" }, adminToken),
  );
  eceBranchId = branch?.branchId ?? null;
}
if (eceBranchId) {
  await attempt("ECE HOD", () =>
    api(
      "/api/accounts",
      "POST",
      { role: "hod", name: "Test ECE HOD", username: "ecehod01", password: TEST_PASSWORD, collegeId, branchId: eceBranchId },
      adminToken,
    ),
  );
  const eceHodToken = await signIn("ecehod01", TEST_PASSWORD);
  if (eceHodToken) {
    await seedBranch(eceHodToken, [
      { label: "EC-S1", className: "A", sectionName: "A", semester: 1, batch: "2026", code: "E1A", tgUsername: "tge1a01", crUsername: "cre1a01" },
      { label: "EC-S2", className: "B", sectionName: "B", semester: 2, batch: "2025", code: "E2B", tgUsername: "tge2b01", crUsername: "cre2b01" },
    ]);
  } else {
    summary.errors.push("ECE HOD token: could not sign in");
  }
}

console.log(JSON.stringify(summary, null, 2));
