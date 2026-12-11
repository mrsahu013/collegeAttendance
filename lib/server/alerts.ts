/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/alerts.ts — SUPABASE VERSION.
 *
 * FIREBASE ROLLBACK NOTE:
 *   Firestore collections `sections`, `students`, `attendance` and
 *   `notifications` are now Postgres tables with snake_case columns; the
 *   alert fields live in the `payload` jsonb column. Restore the adminDb()
 *   version from git to roll back.
 */

import { supabaseAdmin } from "@/lib/supabase/server";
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
  const db = supabaseAdmin();
  const [sectionRes, studentsRes, attendanceRes] = await Promise.all([
    db.from("sections").select("*").eq("id", sectionId).maybeSingle(),
    db.from("students").select("*").eq("section_id", sectionId),
    db.from("attendance").select("*").eq("section_id", sectionId).limit(1000),
  ]);

  if (!sectionRes.data) return { checked: 0, alerts: 0 };

  const section = sectionRes.data as Record<string, any>;
  const week = isoWeekKey();
  const docs = (attendanceRes.data ?? []) as Record<string, any>[];
  let alerts = 0;

  // FIREBASE ROLLBACK NOTE: Firestore student docs had `userId`; public.students
  // has no such column, so resolve it once from public.users by roll number.
  const usersRes = await db.from("users").select("uid, roll_number").eq("role", "student");
  const uidByRoll = new Map<string, string>();
  (usersRes.data ?? []).forEach((user: any) => {
    if (user.roll_number) uidByRoll.set(String(user.roll_number), String(user.uid));
  });

  const students = (studentsRes.data ?? []) as Record<string, any>[];
  for (const student of students) {
    const studentId = String(student.id ?? "");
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
    const notificationId = `${studentId}_low_${week}`;

    if (marked > 0 && needsAttention(percent)) {
      const userIds = [
        uidByRoll.get(String(student.roll_number ?? "")) ?? "",
        ...((section.cr_uids ?? []) as string[]),
        ...((section.tg_uids ?? []) as string[]),
      ].filter(Boolean);

      if (userIds.length) {
        await db.from("notifications").upsert({
          id: notificationId,
          student_id: studentId,
          section_id: sectionId,
          week,
          type: "low_attendance",
          payload: {
            userIds,
            title: "Attendance alert",
            body: `${student.name ?? "A student"} is at ${percent}% — minimum attendance is ${ATTENDANCE_MINIMUM}% (alert at ${ATTENDANCE_ALERT}%).`,
            tone: percent < ATTENDANCE_MINIMUM ? "danger" : "warning",
            percent,
          },
          created_at: new Date().toISOString(),
        });
        alerts += 1;
      }
    } else {
      await db.from("notifications").delete().eq("id", notificationId);
    }
  }

  return { checked: students.length, alerts };
}

/** Used by the nightly cron to refresh alerts across every section. */
export async function syncAllAlerts() {
  const db = supabaseAdmin();
  const { data: sections } = await db.from("sections").select("id");
  let checked = 0;
  let alerts = 0;
  for (const section of sections ?? []) {
    const result = await syncSectionAlerts(String((section as any).id));
    checked += result.checked;
    alerts += result.alerts;
  }
  return { sections: sections?.length ?? 0, checked, alerts };
}
