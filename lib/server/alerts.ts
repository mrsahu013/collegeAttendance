/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/alerts.ts
 */

import { adminDb } from "@/lib/firebase/admin";
import { ATTENDANCE_ALERT, ATTENDANCE_MINIMUM, needsAttention } from "@/lib/attendance-policy";

// Boolean check used for conditional logic: `isoWeekKey`.
export function isoWeekKey(date = new Date()) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNumber + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(
    (target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000),
  );
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * Creates / refreshes one notification per student per week when their
 * attendance drops below the alert level. The student, their CRs and their
 * TGs all receive it. Deterministic ids keep repeated saves from spamming.
 */
export async function syncSectionAlerts(sectionId: string) {
  const db = adminDb();
  const [sectionSnap, studentsSnap, attendanceSnap] = await Promise.all([
    db.doc(`sections/${sectionId}`).get(),
    db.collection("students").where("sectionId", "==", sectionId).get(),
    db.collection("attendance").where("sectionId", "==", sectionId).limit(1000).get(),
  ]);

  if (!sectionSnap.exists) return { checked: 0, alerts: 0 };

  const section = sectionSnap.data() ?? {};
  const week = isoWeekKey();
  const docs = attendanceSnap.docs.map((doc) => doc.data() ?? {});
  let alerts = 0;

  for (const studentDoc of studentsSnap.docs) {
    const student = studentDoc.data() ?? {};
    const studentId = studentDoc.id;
    let present = 0;
    let late = 0;
    let absent = 0;

    for (const doc of docs) {
      const status = (doc.records ?? {})[studentId];
      if (status === "present") present += 1;
      else if (status === "late") late += 1;
      else if (status === "absent") absent += 1;
    }

    const marked = present + late + absent;
    const percent = marked ? Math.round(((present + late) / marked) * 100) : 0;
    const ref = db.doc(`notifications/${studentId}_low_${week}`);

    if (marked > 0 && needsAttention(percent)) {
      const userIds = [
        String(student.userId ?? ""),
        ...((section.crUids ?? []) as string[]),
        ...((section.tgUids ?? []) as string[]),
      ].filter(Boolean);

      if (userIds.length) {
        await ref.set({
          userIds,
          title: "Attendance alert",
          body: `${student.name ?? "A student"} is at ${percent}% — minimum attendance is ${ATTENDANCE_MINIMUM}% (alert at ${ATTENDANCE_ALERT}%).`,
          tone: percent < ATTENDANCE_MINIMUM ? "danger" : "warning",
          createdAt: new Date(),
          sectionId,
          studentId,
          percent,
        });
        alerts += 1;
      }
    } else {
      await ref.delete().catch(() => undefined);
    }
  }

  return { checked: studentsSnap.size, alerts };
}

/** Used by the nightly cron to refresh alerts across every section. */
export async function syncAllAlerts() {
  const db = adminDb();
  const sections = await db.collection("sections").get();
  let checked = 0;
  let alerts = 0;
  for (const section of sections.docs) {
    const result = await syncSectionAlerts(section.id);
    checked += result.checked;
    alerts += result.alerts;
  }
  return { sections: sections.size, checked, alerts };
}
