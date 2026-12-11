/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/cron/weekly-reports/route.ts
 */

/**
 * Scheduled job - generates weekly branch reports every Monday.
 */

import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import { formatISODate } from "@/lib/utils";
import { handleApiError } from "@/lib/server/auth";
import { assertCron } from "@/lib/server/cron";
import { isoWeekKey } from "@/lib/server/alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 24 * 3600 * 1000;

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    assertCron(request);
    const db = adminDb();
    const now = new Date();
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const startDate = monday.toISOString().slice(0, 10);
    const endDate = new Date(monday.getTime() + 6 * DAY).toISOString().slice(0, 10);
    const week = isoWeekKey(now);

    const branches = await db.collection("branches").get();
    let reports = 0;

    for (const branch of branches.docs) {
      const [attendance, sections, students] = await Promise.all([
        db
          .collection("attendance")
          .where("branchId", "==", branch.id)
          .where("date", ">=", startDate)
          .where("date", "<=", endDate)
          .limit(1000)
          .get(),
        db.collection("sections").where("branchId", "==", branch.id).get(),
        db.collection("students").where("branchId", "==", branch.id).get(),
      ]);

      const sectionNames = new Map(sections.docs.map((doc) => [doc.id, String(doc.data().name ?? doc.id)]));
      const rows = attendance.docs
        .sort((a, b) => String(b.data().date ?? "").localeCompare(String(a.data().date ?? "")))
        .map((doc) => {
          const data = doc.data() ?? {};
          const summary = (data.summary ?? {}) as Record<string, number>;
          const marked = (summary.present ?? 0) + (summary.late ?? 0) + (summary.absent ?? 0);
          return {
            Date: formatISODate(String(data.date ?? "")),
            Semester: Number(data.semester ?? 1),
            Section: sectionNames.get(String(data.sectionId ?? "")) ?? String(data.sectionId ?? ""),
            Present: summary.present ?? 0,
            Late: summary.late ?? 0,
            Absent: summary.absent ?? 0,
            Total: marked,
            "Attendance (%)": marked
              ? Math.round(((summary.present ?? 0) + (summary.late ?? 0)) / marked * 100)
              : 0,
            "Updated by": String(data.updatedByName ?? ""),
          };
        });

      const studentRows = students.docs.map((doc) => {
        const student = doc.data() ?? {};
        const studentId = doc.id;
        let present = 0;
        let late = 0;
        let absent = 0;
        for (const session of attendance.docs) {
          const status = (session.data().records ?? {})[studentId];
          if (status === "present") present += 1;
          else if (status === "late") late += 1;
          else if (status === "absent") absent += 1;
        }
        const marked = present + late + absent;
        return {
          "Roll number": String(student.rollNumber ?? ""),
          Name: String(student.name ?? ""),
          Present: present + late,
          Absent: absent,
          "Total marked days": marked,
          "Present percentage (%)": marked ? Math.round(((present + late) / marked) * 100) : 0,
        };
      });

      await db.doc(`weekly_reports/${branch.id}_${week}`).set({
        branchId: branch.id,
        branchName: String(branch.data().name ?? ""),
        collegeId: String(branch.data().collegeId ?? ""),
        week,
        startDate,
        endDate,
        rows,
        studentRows,
        createdAt: new Date(),
      });
      reports += 1;
    }

    return NextResponse.json({ ok: true, week, startDate, endDate, reports });
  } catch (error) {
    return handleApiError(error);
  }
}
