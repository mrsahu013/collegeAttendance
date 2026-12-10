/**
 * One-off migration: assign batch 2025 to every student/section in semester-3
 * CSIT classes. Run with: node scripts/set-batch.mjs
 *
 * Safe to re-run: it only writes the literal batch value "2025" and never
 * touches other semesters or branches.
 */
import fs from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const BATCH = process.env.TARGET_BATCH ?? "2025";
const BRANCH_CODE = process.env.TARGET_BRANCH_CODE ?? "CSIT";
const SEMESTER = Number(process.env.TARGET_SEMESTER ?? 3);

const text = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const match = /FIREBASE_SERVICE_ACCOUNT\s*=\s*(\{[\s\S]*?\})(?=\s*NEXT_PUBLIC_|$)/.exec(text);
if (!match) throw new Error("FIREBASE_SERVICE_ACCOUNT not found in .env.local");
let raw = match[1]
  .replace(/(-----BEGIN PRIVATE KEY-----)([\s\S]*?)(-----END PRIVATE KEY-----)/, (_m, a, key, c) =>
    a + key.replace(/\r?\n/g, "\\n") + c,
  )
  .replace(/\r?\n/g, "");
const serviceAccount = JSON.parse(raw);

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function commitInBatches(writes) {
  for (let index = 0; index < writes.length; index += 400) {
    const batch = db.batch();
    for (const { ref, data } of writes.slice(index, index + 400)) {
      batch.set(ref, { ...data, updatedAt: new Date() }, { merge: true });
    }
    await batch.commit();
  }
}

const branchSnap = await db
  .collection("branches")
  .where("code", "==", BRANCH_CODE)
  .limit(1)
  .get();
if (branchSnap.empty) throw new Error(`Branch with code ${BRANCH_CODE} not found.`);
const branchId = branchSnap.docs[0].id;

const classes = await db
  .collection("classes")
  .where("branchId", "==", branchId)
  .get();
const classIds = classes.docs
  .filter((doc) => Number(doc.data().semester ?? 1) === SEMESTER)
  .map((doc) => doc.id);

const sections = await db.collection("sections").where("branchId", "==", branchId).get();
const targetSections = sections.docs.filter((doc) => classIds.includes(String(doc.data().classId ?? "")));
const sectionIds = targetSections.map((doc) => doc.id);

const writes = [];
for (const section of targetSections) {
  if (String(section.data().batch ?? "") !== BATCH) {
    writes.push({ ref: section.ref, data: { batch: BATCH } });
  }
}

let students = [];
for (let index = 0; index < sectionIds.length; index += 30) {
  const snap = await db
    .collection("students")
    .where("sectionId", "in", sectionIds.slice(index, index + 30))
    .get();
  students.push(...snap.docs);
}

for (const student of students) {
  const data = student.data() ?? {};
  if (String(data.batch ?? "") !== BATCH) {
    writes.push({ ref: student.ref, data: { batch: BATCH } });
  }
  if (data.userId) {
    writes.push({ ref: db.doc(`users/${String(data.userId)}`), data: { batch: BATCH } });
  }
}

// Keep already-saved attendance rows consistent with the new batch context.
const sectionById = new Map(targetSections.map((doc) => [doc.id, doc.data() ?? {}]));
for (let index = 0; index < sectionIds.length; index += 30) {
  const snap = await db
    .collection("attendance")
    .where("sectionId", "in", sectionIds.slice(index, index + 30))
    .get();
  for (const doc of snap.docs) {
    const data = doc.data() ?? {};
    const section = sectionById.get(String(data.sectionId ?? "")) ?? {};
    const label = [BATCH, BRANCH_CODE, `Sem ${SEMESTER}`, String(section.name ?? "")]
      .filter(Boolean)
      .join(" · ");
    if (String(data.batch ?? "") !== BATCH || String(data.label ?? "") !== label) {
      writes.push({ ref: doc.ref, data: { batch: BATCH, label } });
    }
  }
}

// Teacher Guardians inherit the batch of the sections they supervise.
const tgUids = new Set();
for (const section of targetSections) {
  for (const uid of section.data()?.tgUids ?? []) {
    if (uid) tgUids.add(String(uid));
  }
}
for (const uid of tgUids) {
  writes.push({ ref: db.doc(`users/${uid}`), data: { batch: BATCH } });
}

await commitInBatches(writes);
console.log(
  JSON.stringify(
    {
      branch: branchId,
      semester: SEMESTER,
      batch: BATCH,
      sections: sectionIds.length,
      students: students.length,
      documentsUpdated: writes.length,
    },
    null,
    2,
  ),
);
