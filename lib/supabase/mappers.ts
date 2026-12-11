/**
 * Row (snake_case, Supabase) -> app type (camelCase) mappers.
 * Drop-in replacement for the mapping part of lib/hooks/mappers.ts.
 * FIELD MAP mirrors the old Firestore document keys so UI code is unchanged.
 */

import type { AccountStatus, AttendanceRecords, Role } from "@/lib/types";

type Row = Record<string, unknown>;

const str = (v: unknown) => (v == null ? "" : String(v));
const num = (v: unknown, d = 1) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const arr = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x)) : []);
const json = (v: unknown): Record<string, any> => (typeof v === "object" && v !== null ? v as Record<string, any> : {});

export function mapUser(row: Row) {
  return {
    uid: str(row.uid), id: str(row.uid),
    name: str(row.name) || "Unnamed",
    username: str(row.username),
    role: (str(row.role) || "student") as Role,
    email: str(row.email),
    status: (str(row.status) === "inactive" ? "inactive" : "active") as AccountStatus,
    mustChangePassword: Boolean(row.must_change_password),
    collegeId: str(row.college_id) || undefined,
    collegeName: str(row.college_name) || undefined,
    branchId: str(row.branch_id) || undefined,
    branchName: str(row.branch_name) || undefined,
    classId: str(row.class_id) || undefined,
    sectionId: str(row.section_id) || undefined,
    sectionName: str(row.section_name) || undefined,
    linkedStudentId: str(row.linked_student_id) || undefined,
    linkedStudentName: str(row.linked_student_name) || undefined,
    rollNumber: str(row.roll_number) || undefined,
    batch: str(row.batch) || undefined,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function mapStudent(row: Row) {
  return {
    id: str(row.id), name: str(row.name), rollNumber: str(row.roll_number),
    sectionId: str(row.section_id), classId: str(row.class_id) || undefined,
    batch: str(row.batch) || undefined,
    collegeId: str(row.college_id) || undefined,
    branchId: str(row.branch_id) || undefined,
    email: str(row.email) || undefined,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function mapClass(row: Row) {
  return {
    id: str(row.id), name: str(row.name), semester: num(row.semester),
    collegeId: str(row.college_id) || undefined,
    branchId: str(row.branch_id) || undefined,
    year: str(row.year) || undefined,
  };
}

export function mapSection(row: Row) {
  return {
    id: str(row.id), name: str(row.name), classId: str(row.class_id),
    collegeId: str(row.college_id) || undefined,
    branchId: str(row.branch_id) || undefined,
    batch: str(row.batch) || undefined,
    tgUids: arr(row.tg_uids), crUids: arr(row.cr_uids),
  };
}

export function mapAttendance(row: Row) {
  return {
    id: str(row.id), sectionId: str(row.section_id),
    className: str(row.class_id) || undefined,
    classId: str(row.class_id) || undefined,
    collegeId: str(row.college_id) || undefined,
    branchId: str(row.branch_id) || undefined,
    semester: num(row.semester), batch: str(row.batch) || undefined,
    label: str(row.label) || undefined,
    date: str(row.date).slice(0, 10),
    periodId: str(row.period_id) || undefined,
    periodName: str(row.period_name) || undefined,
    records: json(row.records) as AttendanceRecords,
    summary: json(row.summary),
    updatedBy: str(row.updated_by) || undefined,
    updatedByName: str(row.updated_by_name) || undefined,
    version: num(row.version),
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function mapHistory(row: Row) {
  return {
    id: str(row.id), attendanceId: str(row.attendance_id),
    sectionId: str(row.section_id), date: str(row.date).slice(0, 10),
    actorUid: str(row.actor_uid), actorName: str(row.actor_name),
    action: str(row.action), changes: Array.isArray(row.changes) ? row.changes : [],
    createdAt: row.created_at,
  };
}

export function mapPeriod(row: Row) {
  return { id: str(row.id), sectionId: str(row.section_id), name: str(row.name), order: num(row.order, 0) };
}
