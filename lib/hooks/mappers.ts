/**
 * Compatibility mapper layer — SUPABASE VERSION.
 *
 * Row mapping now lives in @/lib/supabase/mappers (snake_case Postgres row ->
 * camelCase app object). This file re-exports those mappers and adds the few
 * legacy fields the Postgres tables do not store (status, studentCount,
 * studentUids, username, ...), so every existing import keeps its old return
 * shape. Callers may use either `(row)` or the old `(id, data)` signature.
 *
 * FIREBASE ROLLBACK NOTE:
 *   The old Firestore version of this file (with `DocumentData` and
 *   `toDate`/`timeAgo` from lib/firebase/converters) is in git history before
 *   this migration. Restore it and switch lib/hooks/* imports back to
 *   @/lib/firebase/hooks + @/lib/firebase/converters to roll back.
 */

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
import {
  mapAttendance as mapAttendanceRow,
  mapClass as mapClassRow,
  mapHistory as mapHistoryRow,
  mapPeriod as mapPeriodRow,
  mapSection as mapSectionRow,
  mapStudent as mapStudentRow,
  mapUser as mapUserRow,
} from "@/lib/supabase/mappers";

// Direct re-exports of the Supabase row mappers, kept for callers that want to
// migrate to the new module one import at a time.
export {
  mapAttendance as mapAttendanceRow,
  mapClass as mapClassRow,
  mapHistory as mapHistoryRow,
  mapPeriod as mapPeriodRow,
  mapSection as mapSectionRow,
  mapStudent as mapStudentRow,
  mapUser as mapUserRow,
} from "@/lib/supabase/mappers";

type Row = Record<string, unknown>;

const str = (value: unknown) => (value == null ? "" : String(value));
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const arr = (value: unknown) => (Array.isArray(value) ? value.map((item) => String(item)) : []);
const json = (value: unknown): Row =>
  typeof value === "object" && value !== null ? (value as Row) : {};

const snakeKey = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/**
 * Old callers pass camelCase Firestore data and a separate document id.
 * Supabase mappers read snake_case columns, so copy camelCase keys into their
 * snake_case aliases before delegating. Both call styles then work.
 */
function normalizeRow(row: Row): Row {
  const normalized: Row = { ...row };
  Object.keys(row).forEach((key) => {
    const alias = snakeKey(key);
    if (alias !== key && normalized[alias] === undefined) normalized[alias] = row[key];
  });
  return normalized;
}

function toRow(idOrRow: Row | string, data?: Row): Row {
  if (typeof idOrRow === "string") {
    const row = normalizeRow(data ?? {});
    if (row.uid == null) row.uid = idOrRow;
    if (row.id == null) row.id = idOrRow;
    return row;
  }
  return normalizeRow(idOrRow);
}

const activeStatus = (value: unknown) => (str(value) === "inactive" ? "inactive" : "active");

// No firebase/firestore import: handle Date, ISO string, epoch ms and the old
// Timestamp-like `{ toDate() }` shape with plain duck typing.
function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === "object" && "toDate" in value) {
    const method = (value as { toDate?: () => Date }).toDate;
    if (typeof method === "function") return method.call(value);
  }
  return null;
}

function timeAgo(value: unknown): string {
  const date = toDate(value);
  if (!date) return "—";
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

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

function summaryOf(value: unknown, records: AttendanceRecords): AttendanceSummary {
  const raw = typeof value === "object" && value !== null ? (value as Partial<AttendanceSummary>) : {};
  const complete = [raw.present, raw.absent, raw.late, raw.unmarked, raw.total]
    .every((count) => typeof count === "number");
  return complete ? (raw as AttendanceSummary) : summarize(records);
}

// Mapper/formatter: converts data into a display or app shape: `mapCollege`.
export function mapCollege(idOrRow: Row | string, data?: Row): College {
  const row = toRow(idOrRow, data);
  return {
    id: str(row.id),
    name: str(row.name),
    code: str(row.code),
    city: str(row.city),
    status: activeStatus(row.status),
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapBranch`.
export function mapBranch(idOrRow: Row | string, data?: Row): Branch {
  const row = toRow(idOrRow, data);
  return {
    id: str(row.id),
    collegeId: str(row.college_id),
    collegeName: row.college_name ? str(row.college_name) : undefined,
    name: str(row.name),
    code: str(row.code),
    hodUid: row.hod_uid ? str(row.hod_uid) : undefined,
    hodName: row.hod_name ? str(row.hod_name) : undefined,
    status: activeStatus(row.status),
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapClass`.
export function mapClass(idOrRow: Row | string, data?: Row): ClassRoom {
  const row = toRow(idOrRow, data);
  const base = mapClassRow(row);
  return {
    id: base.id,
    collegeId: str(base.collegeId ?? ""),
    branchId: str(base.branchId ?? ""),
    name: base.name,
    year: str(base.year ?? base.name),
    semester: base.semester,
    status: activeStatus(row.status),
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapSection`.
export function mapSection(idOrRow: Row | string, data?: Row): Section {
  const row = toRow(idOrRow, data);
  const base = mapSectionRow(row);
  return {
    id: base.id,
    collegeId: str(base.collegeId ?? ""),
    branchId: str(base.branchId ?? ""),
    classId: base.classId,
    name: base.name,
    tgUids: base.tgUids,
    crUids: base.crUids,
    studentUids: arr(row.student_uids ?? row.studentUids),
    studentCount: num(row.student_count ?? row.studentCount, 0),
    batch: base.batch,
    status: activeStatus(row.status),
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapPeriod`.
export function mapPeriod(idOrRow: Row | string, data?: Row): Period {
  const row = toRow(idOrRow, data);
  const base = mapPeriodRow(row);
  return {
    id: base.id,
    sectionId: base.sectionId,
    name: base.name,
    code: str(row.code ?? ""),
    order: base.order,
    collegeId: str(row.college_id ?? row.collegeId ?? ""),
    branchId: str(row.branch_id ?? row.branchId ?? ""),
    classId: str(row.class_id ?? row.classId ?? ""),
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapStudent`.
export function mapStudent(idOrRow: Row | string, data?: Row): Student {
  const row = toRow(idOrRow, data);
  const base = mapStudentRow(row);
  return {
    id: base.id,
    name: base.name,
    rollNumber: base.rollNumber,
    username: str(row.username ?? row.roll_number ?? row.rollNumber ?? base.rollNumber),
    sectionId: base.sectionId,
    classId: str(base.classId ?? ""),
    branchId: str(row.branch_id ?? row.branchId ?? base.branchId ?? ""),
    collegeId: str(row.college_id ?? row.collegeId ?? base.collegeId ?? ""),
    userId: str(row.user_id ?? row.userId ?? ""),
    semester: row.semester == null ? undefined : num(row.semester),
    batch: base.batch,
    status: activeStatus(row.status),
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapUser`.
export function mapUser(idOrRow: Row | string, data?: Row): UserProfile {
  const row = toRow(idOrRow, data);
  const base = mapUserRow(row);
  return {
    uid: base.uid,
    name: base.name,
    username: base.username,
    role: base.role,
    email: base.email,
    status: base.status,
    mustChangePassword: base.mustChangePassword,
    collegeId: base.collegeId,
    collegeName: base.collegeName,
    branchId: base.branchId,
    branchName: base.branchName,
    classId: base.classId,
    sectionId: base.sectionId,
    sectionName: base.sectionName,
    linkedStudentId: base.linkedStudentId,
    linkedStudentName: base.linkedStudentName,
    rollNumber: base.rollNumber,
    batch: base.batch,
    createdAt: base.createdAt,
    updatedAt: base.updatedAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapAttendance`.
export function mapAttendance(idOrRow: Row | string, data?: Row): AttendanceDoc {
  const row = toRow(idOrRow, data);
  const base = mapAttendanceRow(row);
  const records = base.records as AttendanceRecords;
  return {
    id: base.id,
    sectionId: base.sectionId,
    collegeId: base.collegeId,
    branchId: base.branchId,
    classId: base.classId,
    semester: row.semester == null ? undefined : num(row.semester),
    batch: base.batch,
    label: base.label,
    periodId: base.periodId,
    periodName: base.periodName,
    date: base.date,
    records,
    summary: summaryOf(row.summary ?? base.summary, records),
    updatedBy: str(row.updated_by ?? row.updatedBy ?? ""),
    updatedByName: str(row.updated_by_name ?? row.updatedByName ?? ""),
    updatedAt: row.updated_at ?? row.updatedAt,
    version: base.version,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapHistory`.
export function mapHistory(idOrRow: Row | string, data?: Row): AttendanceHistoryEntry {
  const row = toRow(idOrRow, data);
  const base = mapHistoryRow(row);
  return {
    id: base.id,
    attendanceId: base.attendanceId,
    sectionId: base.sectionId,
    date: base.date,
    batch: row.batch ? str(row.batch) : undefined,
    periodId: row.period_id ? str(row.period_id) : undefined,
    periodName: row.period_name ? str(row.period_name) : undefined,
    actorUid: base.actorUid,
    actorName: base.actorName,
    action: base.action as AttendanceHistoryEntry["action"],
    changes: base.changes,
    createdAt: row.created_at ?? row.createdAt,
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapActivity`.
export function mapActivity(idOrRow: Row | string, data?: Row): ActivityItem {
  const row = toRow(idOrRow, data);
  const action = str(row.action);
  const stored = row.category as ActivityItem["category"] | undefined;
  const tone = row.tone as ActivityItem["tone"] | undefined;
  const createdAt = toDate(row.created_at ?? row.createdAt);
  return {
    id: str(row.id),
    actor: str(row.actor_name ?? row.actorName) || "System",
    role: str(row.role) as ActivityItem["role"],
    action,
    target: str(row.target),
    at: timeAgo(row.created_at ?? row.createdAt),
    createdAt: createdAt?.toISOString() ?? undefined,
    category:
      stored === "user" || stored === "structure" || stored === "attendance"
        ? stored
        : inferActivityCategory(action),
    tone: tone === "success" || tone === "warning" || tone === "danger" ? tone : "default",
  };
}

// Mapper/formatter: converts data into a display or app shape: `mapWeeklyReport`.
export function mapWeeklyReport(idOrRow: Row | string, data?: Row): WeeklyReport {
  const row = toRow(idOrRow, data);
  const payload = json(row.payload);
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  const studentRowsValue = payload.studentRows ?? payload.student_rows;
  const studentRows = Array.isArray(studentRowsValue) ? studentRowsValue : [];
  return {
    id: str(row.id),
    branchId: str(row.branch_id ?? row.branchId ?? ""),
    branchName: str(row.branch_name ?? row.branchName ?? ""),
    week: str(row.week),
    startDate: str(payload.startDate ?? payload.start_date ?? row.start_date ?? row.startDate),
    endDate: str(payload.endDate ?? payload.end_date ?? row.end_date ?? row.endDate),
    rowCount: rows.length || num(payload.rowCount ?? payload.row_count, 0),
    studentCount: studentRows.length || num(payload.studentCount ?? payload.student_count, 0),
    createdAt: row.created_at ?? row.createdAt,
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
