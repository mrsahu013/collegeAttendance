/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/mappers.ts
 */

/**
 * Pure mapper functions: Firestore data -> typed app objects.
 * Keep filtering/percentage logic here (or in useMemo) rather than
 * inside a row loop, to avoid stale-semester bugs.
 */

import type { DocumentData } from "firebase/firestore";

import { inferActivityCategory } from "@/lib/activity";
import type {
  ActivityItem,
  AttendanceDoc,
  AttendanceHistoryEntry,
  AttendanceRecords,
  AttendanceStatus,
  AttendanceSummary,
  Branch,
  ClassRoom,
  College,
  Period,
  Section,
  Student,
  UserProfile,
  WeeklyReport,
} from "@/lib/types";
import { timeAgo, toDate } from "@/lib/firebase/converters";

// Helper function `summarize`.
export function summarize(records: AttendanceRecords): AttendanceSummary {
  const summary: AttendanceSummary = {
    present: 0,
    absent: 0,
    late: 0,
    unmarked: 0,
    total: 0,
  };
  Object.values(records).forEach((status) => {
    summary.total += 1;
    summary[status] += 1;
  });
  return summary;
}

// Mapper/formatter: converts data into a display or app shape: `mapCollege`.
export function mapCollege(id: string, data: DocumentData): College {
  return {
    id,
    name: String(data.name ?? ""),
    code: String(data.code ?? ""),
    city: String(data.city ?? ""),
    status: data.status === "inactive" ? "inactive" : "active",
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapBranch`.
export function mapBranch(id: string, data: DocumentData): Branch {
  return {
    id,
    collegeId: String(data.collegeId ?? ""),
    collegeName: data.collegeName ? String(data.collegeName) : undefined,
    name: String(data.name ?? ""),
    code: String(data.code ?? ""),
    hodUid: data.hodUid ? String(data.hodUid) : undefined,
    hodName: data.hodName ? String(data.hodName) : undefined,
    status: data.status === "inactive" ? "inactive" : "active",
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapClass`.
export function mapClass(id: string, data: DocumentData): ClassRoom {
  return {
    id,
    collegeId: String(data.collegeId ?? ""),
    branchId: String(data.branchId ?? ""),
    name: String(data.name ?? ""),
    year: String(data.year ?? data.name ?? ""),
    semester: Number(data.semester ?? 1),
    status: data.status === "inactive" ? "inactive" : "active",
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapSection`.
export function mapSection(id: string, data: DocumentData): Section {
  return {
    id,
    collegeId: String(data.collegeId ?? ""),
    branchId: String(data.branchId ?? ""),
    classId: String(data.classId ?? ""),
    name: String(data.name ?? ""),
    tgUids: Array.isArray(data.tgUids) ? data.tgUids.map(String) : [],
    crUids: Array.isArray(data.crUids) ? data.crUids.map(String) : [],
    studentUids: Array.isArray(data.studentUids) ? data.studentUids.map(String) : [],
    studentCount: Number(data.studentCount ?? 0),
    batch: data.batch ? String(data.batch) : undefined,
    status: data.status === "inactive" ? "inactive" : "active",
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapPeriod`.
export function mapPeriod(id: string, data: DocumentData): Period {
  return {
    id,
    sectionId: String(data.sectionId ?? ""),
    name: String(data.name ?? ""),
    code: String(data.code ?? ""),
    order: Number(data.order ?? 0),
    collegeId: String(data.collegeId ?? ""),
    branchId: String(data.branchId ?? ""),
    classId: String(data.classId ?? ""),
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapStudent`.
export function mapStudent(id: string, data: DocumentData): Student {
  return {
    id,
    name: String(data.name ?? ""),
    rollNumber: String(data.rollNumber ?? ""),
    username: String(data.username ?? data.rollNumber ?? ""),
    sectionId: String(data.sectionId ?? ""),
    classId: String(data.classId ?? ""),
    branchId: String(data.branchId ?? ""),
    collegeId: String(data.collegeId ?? ""),
    userId: String(data.userId ?? ""),
    semester: data.semester ? Number(data.semester) : undefined,
    batch: data.batch ? String(data.batch) : undefined,
    status: data.status === "inactive" ? "inactive" : "active",
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapUser`.
export function mapUser(uid: string, data: DocumentData): UserProfile {
  return {
    uid,
    name: String(data.name ?? ""),
    username: String(data.username ?? ""),
    role: data.role,
    email: String(data.email ?? ""),
    status: data.status === "inactive" ? "inactive" : "active",
    mustChangePassword: Boolean(data.mustChangePassword),
    collegeId: data.collegeId ? String(data.collegeId) : undefined,
    collegeName: data.collegeName ? String(data.collegeName) : undefined,
    branchId: data.branchId ? String(data.branchId) : undefined,
    branchName: data.branchName ? String(data.branchName) : undefined,
    classId: data.classId ? String(data.classId) : undefined,
    sectionId: data.sectionId ? String(data.sectionId) : undefined,
    sectionName: data.sectionName ? String(data.sectionName) : undefined,
    linkedStudentId: data.linkedStudentId ? String(data.linkedStudentId) : undefined,
    linkedStudentName: data.linkedStudentName ? String(data.linkedStudentName) : undefined,
    rollNumber: data.rollNumber ? String(data.rollNumber) : undefined,
    batch: data.batch ? String(data.batch) : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapAttendance`.
export function mapAttendance(id: string, data: DocumentData): AttendanceDoc {
  const records = (data.records ?? {}) as AttendanceRecords;
  return {
    id,
    sectionId: String(data.sectionId ?? ""),
    collegeId: data.collegeId ? String(data.collegeId) : undefined,
    branchId: data.branchId ? String(data.branchId) : undefined,
    classId: data.classId ? String(data.classId) : undefined,
    semester: data.semester ? Number(data.semester) : undefined,
    batch: data.batch ? String(data.batch) : undefined,
    label: data.label ? String(data.label) : undefined,
    periodId: data.periodId ? String(data.periodId) : undefined,
    periodName: data.periodName ? String(data.periodName) : undefined,
    date: String(data.date ?? ""),
    records,
    summary: (data.summary as AttendanceSummary) ?? summarize(records),
    updatedBy: String(data.updatedBy ?? ""),
    updatedByName: String(data.updatedByName ?? ""),
    updatedAt: toDate(data.updatedAt),
    version: Number(data.version ?? 1),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapHistory`.
export function mapHistory(id: string, data: DocumentData): AttendanceHistoryEntry {
  return {
    id,
    attendanceId: String(data.attendanceId ?? ""),
    sectionId: String(data.sectionId ?? ""),
    date: String(data.date ?? ""),
    batch: data.batch ? String(data.batch) : undefined,
    periodId: data.periodId ? String(data.periodId) : undefined,
    periodName: data.periodName ? String(data.periodName) : undefined,
    actorUid: String(data.actorUid ?? ""),
    actorName: String(data.actorName ?? ""),
    action: (data.action as AttendanceHistoryEntry["action"]) ?? "updated",
    changes: Array.isArray(data.changes) ? data.changes : [],
    createdAt: toDate(data.createdAt),
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapActivity`.
export function mapActivity(id: string, data: DocumentData): ActivityItem {
  const tone = data.tone as ActivityItem["tone"];
  const action = String(data.action ?? "");
  const stored = data.category as ActivityItem["category"] | undefined;
  return {
    id,
    actor: String(data.actorName ?? "System"),
    role: data.role,
    action,
    target: String(data.target ?? ""),
    at: timeAgo(data.createdAt),
    createdAt: toDate(data.createdAt)?.toISOString() ?? undefined,
    category:
      stored === "user" || stored === "structure" || stored === "attendance"
        ? stored
        : inferActivityCategory(action),
    tone: tone ?? "default",
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapWeeklyReport`.
export function mapWeeklyReport(id: string, data: DocumentData): WeeklyReport {
  return {
    id,
    branchId: String(data.branchId ?? ""),
    branchName: String(data.branchName ?? ""),
    week: String(data.week ?? ""),
    startDate: String(data.startDate ?? ""),
    endDate: String(data.endDate ?? ""),
    rowCount: Array.isArray(data.rows) ? data.rows.length : 0,
    studentCount: Array.isArray(data.studentRows) ? data.studentRows.length : 0,
    createdAt: toDate(data.createdAt),
  };
}

// Helper function `percentage`.
export function percentage(summary: AttendanceSummary) {
  const marked = summary.present + summary.absent + summary.late;
  if (!marked) return 0;
  return Math.round(((summary.present + summary.late) / marked) * 100);
}

// Helper function `studentPercentage`.
export function studentPercentage(records: AttendanceStatus[]) {
  const marked = records.filter((status) => status !== "unmarked");
  if (!marked.length) return 0;
  const present = marked.filter((status) => status === "present" || status === "late").length;
  return Math.round((present / marked.length) * 100);
}
