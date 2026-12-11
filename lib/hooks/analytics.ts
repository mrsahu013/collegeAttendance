/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/analytics.ts
 */

/**
 * Analytics helpers (percentages, history rows, month calendar matrix).
 * Shared by HOD/TG/CR/Student/Parent dashboards.
 */

import type {
  AttendanceDoc,
  AttendanceSummary,
  Branch,
  Student,
  TrendPoint,
} from "@/lib/types";
import { toISODate } from "@/lib/utils";
import { percentage } from "@/lib/hooks/mappers";

// Helper function `averageAttendance`.
export function averageAttendance(docs: AttendanceDoc[]) {
  const scored = docs.filter((doc) => doc.summary.present + doc.summary.absent + doc.summary.late > 0);
  if (!scored.length) return 0;
  const total = scored.reduce((sum, doc) => sum + percentage(doc.summary), 0);
  return Math.round(total / scored.length);
}

// Mapper/formatter: converts data into a display or app shape: `totalsFromDocs`.
export function totalsFromDocs(docs: AttendanceDoc[]): AttendanceSummary {
  return docs.reduce<AttendanceSummary>(
    (total, doc) => ({
      present: total.present + doc.summary.present,
      absent: total.absent + doc.summary.absent,
      late: total.late + doc.summary.late,
      unmarked: total.unmarked + doc.summary.unmarked,
      total: total.total + doc.summary.total,
    }),
    { present: 0, absent: 0, late: 0, unmarked: 0, total: 0 },
  );
}

// Helper function `monthlyTrend`.
export function monthlyTrend(docs: AttendanceDoc[], months = 6): TrendPoint[] {
  const now = new Date();
  const buckets: TrendPoint[] = [];

  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const inMonth = docs.filter((doc) => doc.date.startsWith(key));
    buckets.push({
      month: date.toLocaleDateString("en-IN", { month: "short" }),
      attendance: averageAttendance(inMonth),
      target: 85,
    });
  }

  return buckets;
}

// Helper function `branchPerformance`.
export function branchPerformance(docs: AttendanceDoc[], branches: Branch[]) {
  return branches
    .map((branch) => {
      const inBranch = docs.filter((doc) => doc.branchId === branch.id);
      return {
        branch: branch.code || branch.name.slice(0, 10),
        attendance: averageAttendance(inBranch),
        count: inBranch.length,
      };
    })
    .filter((row) => row.count > 0);
}

// Helper function `donutFromTotals`.
export function donutFromTotals(summary: AttendanceSummary) {
  const marked = summary.present + summary.absent + summary.late;
  if (!marked) {
    return {
      data: [
        { name: "Present", value: 0, color: "var(--chart-2)" },
        { name: "Late", value: 0, color: "var(--chart-3)" },
        { name: "Absent", value: 0, color: "var(--chart-4)" },
      ],
      total: "—",
    };
  }
  const present = Math.round((summary.present / marked) * 100);
  const late = Math.round((summary.late / marked) * 100);
  const absent = Math.max(0, 100 - present - late);
  return {
    data: [
      { name: "Present", value: present, color: "var(--chart-2)" },
      { name: "Late", value: late, color: "var(--chart-3)" },
      { name: "Absent", value: absent, color: "var(--chart-4)" },
    ],
    total: `${Math.round(((summary.present + summary.late) / marked) * 100)}%`,
  };
}

// Helper function `studentRows`.
export function studentRows(students: Student[], docs: AttendanceDoc[]) {
  return students
    .map((student) => {
      let present = 0;
      let late = 0;
      let absent = 0;
      docs.forEach((doc) => {
        const status = doc.records[student.id];
        if (status === "present") present += 1;
        else if (status === "late") late += 1;
        else if (status === "absent") absent += 1;
      });
      const marked = present + late + absent;
      const percent = marked ? Math.round(((present + late) / marked) * 100) : 0;
      return { student, present, late, absent, marked, percent };
    })
    .sort((a, b) => a.student.rollNumber.localeCompare(b.student.rollNumber, undefined, { numeric: true }));
}

// Helper function `lastNDates`.
export function lastNDates(count: number) {
  const dates: string[] = [];
  const today = new Date();
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    dates.push(toISODate(date));
  }
  return dates;
}

// Helper function `monthLabel`.
export function monthLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

// Helper function `monthMatrix`.
export function monthMatrix(year: number, month: number) {
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ day: number; date: string } | null> = [];
  for (let i = 0; i < startDay; i += 1) cells.push(null);
  for (let day = 1; day <= days; day += 1) {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ day, date });
  }
  return cells;
}
