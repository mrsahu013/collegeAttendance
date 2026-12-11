/**
 * Developer note: Shared project module.
 * File: lib/types.ts
 */

/**
 * Core TypeScript types shared by client and server.
 * Role, SessionUser, Student, Section, AttendanceDoc, etc.
 */

export type Role = "admin" | "hod" | "tg" | "cr" | "student" | "parent";

export type AccountStatus = "active" | "inactive";

export interface UserProfile {
  uid: string;
  name: string;
  username: string;
  role: Role;
  email: string;
  status: AccountStatus;
  mustChangePassword?: boolean;
  title?: string;
  collegeId?: string;
  collegeName?: string;
  branchId?: string;
  branchName?: string;
  classId?: string;
  sectionId?: string;
  sectionName?: string;
  linkedStudentId?: string;
  linkedStudentName?: string;
  rollNumber?: string;
  batch?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SessionUser = UserProfile;

export interface College {
  id: string;
  name: string;
  code: string;
  city: string;
  status: AccountStatus;
  branchCount?: number;
  studentCount?: number;
  staffCount?: number;
  attendance?: number;
  createdAt?: unknown;
}

export interface Branch {
  id: string;
  collegeId: string;
  collegeName?: string;
  name: string;
  code: string;
  hodUid?: string;
  hodName?: string;
  status: AccountStatus;
  createdAt?: unknown;
}

export interface ClassRoom {
  id: string;
  collegeId: string;
  branchId: string;
  name: string;
  year: string;
  semester: number;
  status: AccountStatus;
  createdAt?: unknown;
}

export interface Section {
  id: string;
  collegeId: string;
  branchId: string;
  classId: string;
  name: string;
  tgUids: string[];
  crUids: string[];
  studentUids: string[];
  studentCount: number;
  batch?: string;
  status: AccountStatus;
  createdAt?: unknown;
}

export interface Period {
  id: string;
  sectionId: string;
  name: string;
  code: string;
  order: number;
  collegeId: string;
  branchId: string;
  classId: string;
  createdAt?: unknown;
}

export interface Student {
  id: string;
  name: string;
  rollNumber: string;
  username: string;
  sectionId: string;
  classId: string;
  branchId: string;
  collegeId: string;
  userId: string;
  semester?: number;
  batch?: string;
  status: AccountStatus;
  createdAt?: unknown;
}

export type AttendanceStatus = "present" | "absent" | "late" | "unmarked";

export type AttendanceRecords = Record<string, AttendanceStatus>;

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  unmarked: number;
  total: number;
}

export interface AttendanceDoc {
  id: string;
  sectionId: string;
  collegeId?: string;
  branchId?: string;
  classId?: string;
  semester?: number;
  batch?: string;
  label?: string;
  periodId?: string;
  periodName?: string;
  date: string;
  records: AttendanceRecords;
  summary: AttendanceSummary;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: unknown;
  version: number;
}

export interface AttendanceHistoryEntry {
  id: string;
  attendanceId: string;
  sectionId: string;
  date: string;
  batch?: string;
  periodId?: string;
  periodName?: string;
  actorUid: string;
  actorName: string;
  action: "created" | "updated" | "submitted";
  changes: Array<{
    studentId: string;
    studentName: string;
    from: AttendanceStatus;
    to: AttendanceStatus;
  }>;
  createdAt?: unknown;
}

export interface SubjectAttendance {
  subject: string;
  code: string;
  present: number;
  total: number;
  faculty: string;
}

export interface TrendPoint {
  month: string;
  attendance: number;
  target: number;
}

export type ActivityCategory = "user" | "structure" | "attendance";

export interface ActivityItem {
  id: string;
  actor: string;
  role: Role;
  action: string;
  target: string;
  at: string;
  createdAt?: string;
  category: ActivityCategory;
  tone: "default" | "success" | "warning" | "danger";
}

export interface WeeklyReport {
  id: string;
  branchId: string;
  branchName: string;
  week: string;
  startDate: string;
  endDate: string;
  rowCount: number;
  studentCount: number;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  tone: "default" | "success" | "warning" | "danger";
}

export interface StudentCalendarDay {
  date: string;
  day: number;
  status: AttendanceStatus | "holiday";
}

export interface StudentAttendanceRow {
  date: string;
  status: AttendanceStatus;
}
