/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/semester-data.ts
 */

import type { DocumentData } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/server/auth";
import { semesterOfDoc } from "@/lib/semester";

// Helper function `chunk`.
function chunk<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }
  return out;
}

/** Deletes one completed semester's attendance for a branch; archive is kept. */
export async function deleteBranchSemester(
  branchId: string,
  requested: number,
) {
  const db = adminDb();
  const [classesSnap, sectionsSnap] = await Promise.all([
    db.collection("classes").where("branchId", "==", branchId).get(),
    db.collection("sections").where("branchId", "==", branchId).get(),
  ]);

  const classes = classesSnap.docs.map((doc) => ({
    id: doc.id,
    semester: Number(doc.data().semester ?? 1),
  }));
  const sections = sectionsSnap.docs.map((doc) => ({
    id: doc.id,
    classId: String(doc.data().classId ?? ""),
  }));
  const maxSemester = classes.reduce((max, item) => Math.max(max, item.semester), 1);
  if (requested >= maxSemester) {
    throw new ApiError("Only completed (past) semesters can be deleted.", 400);
  }

  const sessions: Array<{ id: string; data: DocumentData }> = [];
  for (const ids of chunk(sections.map((section) => section.id), 30)) {
    const snap = await db.collection("attendance").where("sectionId", "in", ids).get();
    snap.docs.forEach((doc) => {
      const data = doc.data() ?? {};
      if (semesterOfDoc({ sectionId: data.sectionId, semester: data.semester }, sections, classes) === requested) {
        sessions.push({ id: doc.id, data });
      }
    });
  }

  let batch = db.batch();
  let operations = 0;
  for (const session of sessions) {
    batch.set(db.doc(`attendance_archive/${session.id}_s${requested}`), {
      ...session.data,
      archivedSemester: requested,
      archivedAt: new Date(),
    });
    batch.delete(db.doc(`attendance/${session.id}`));
    operations += 2;
    if (operations >= 450) {
      await batch.commit();
      batch = db.batch();
      operations = 0;
    }
  }
  if (operations > 0) await batch.commit();

  for (const ids of chunk(sessions.map((session) => session.id), 30)) {
    const history = await db
      .collection("attendance_history")
      .where("attendanceId", "in", ids)
      .get();
    if (history.empty) continue;
    const historyBatch = db.batch();
    history.docs.forEach((doc) => historyBatch.delete(doc.ref));
    await historyBatch.commit();
  }

  return { deleted: sessions.length, semester: requested };
}
