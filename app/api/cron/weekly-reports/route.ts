/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/cron/weekly-reports/route.ts
 */

/**
 * Scheduled job - generates weekly branch reports every Monday.
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import { formatISODate } from "@/lib/utils";
import { handleApiError } from "@/lib/server/auth";
import { assertCron } from "@/lib/server/cron";
import { isoWeekKey } from "@/lib/server/alerts";

// FIREBASE ROLLBACK NOTE: Firestore collection queries became Supabase
// from() queries; weekly_reports stores the old document fields in `payload`.
// Restore @/lib/firebase/admin to roll back.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 24 * 3600 * 1000;

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    assertCron(request);
    const db = supabaseAdmin();
    const now = new Date();
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const startDate = monday.toISOString().slice(0, 10);
    const endDate = new Date(monday.getTime() + 6 * DAY).toISOString().slice(0, 10);
    const week = isoWeekKey(now);

    const { data: branches } = await db.from("branches").select("*");
    let reports = 0;

    for (const branch of branches ?? []) {
      const branchRow = branch as any;
      const branchId = String(branchRow.id);
      const [attendanceRes, sectionsRes, studentsRes] = await Promise.all([
        db
          .from("attendance")
          .select("*")
          .eq("branch_id", branchId)
          .gte("date", startDate)
          .lte("date", endDate)
          .limit(1000),
        db.from("sections").select("*").eq("branch_id", branchId),
        db.from("students").select("*").eq("branch_id", branchId),
      ]);

      const attendance = (attendanceRes.data ?? []) as any[];
      const sections = (sectionsRes.data ?? []) as any[];
      const students = (studentsRes.data ?? []) as any[];
      const sectionNames = new Map(sections.map((row) => [String(row.id), String(row.name ?? row.id)]));
      const rows = attendance
        .sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")))
        .map((data) => {
          const summary = (data.summary ?? {}) as Record<string, number>;
          const marked = (summary.present ?? 0) + (summary.late ?? 0) + (summary.absent ?? 0);
          return {
            Date: formatISODate(String(data.date ?? "")),
            Semester: Number(data.semester ?? 1),
            Section: sectionNames.get(String(data.section_id ?? "")) ?? String(data.section_id ?? ""),
            Present: summary.present ?? 0,
            Late: summary.late ?? 0,
            Absent: summary.absent ?? 0,
            Total: marked,
            "Attendance (%)": marked
              ? Math.round(((summary.present ?? 0) + (summary.late ?? 0)) / marked * 100)
              : 0,
            "Updated by": String(data.updated_by_name ?? ""),
          };
        });

      const studentRows = students.map((student) => {
        const studentId = String(student.id);
        let present = 0;
        let late = 0;
        let absent = 0;
        for (const session of attendance) {
          const status = (session.records ?? {})[studentId];
          if (status === "present") present += 1;
          else if (status === "late") late += 1;
          else if (status === "absent") absent += 1;
        }
        const marked = present + late + absent;
        return {
          "Roll number": String(student.roll_number ?? ""),
          Name: String(student.name ?? ""),
          Present: present + late,
          Absent: absent,
          "Total marked days": marked,
          "Present percentage (%)": marked ? Math.round(((present + late) / marked) * 100) : 0,
        };
      });

      // Firestore set({...}) -> Supabase upsert. weekly_reports has only
      // branch_id/week/payload columns, so the old doc fields live in payload.
      const { error: upsertError } = await db.from("weekly_reports").upsert({
        id: `${branchId}_${week}`,
        branch_id: branchId,
        week,
        payload: {
          branchName: String(branchRow.name ?? ""),
          collegeId: String(branchRow.college_id ?? ""),
          startDate,
          endDate,
          rows,
          studentRows,
        },
        created_at: new Date().toISOString(),
      });
      if (upsertError) throw new Error(upsertError.message);
      reports += 1;
    }

    return NextResponse.json({ ok: true, week, startDate, endDate, reports });
  } catch (error) {
    return handleApiError(error);
  }
}
