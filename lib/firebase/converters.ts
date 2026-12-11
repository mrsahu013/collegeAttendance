/**
 * Developer note: Firebase client/admin utility (auth, Firestore, mapping).
 * File: lib/firebase/converters.ts
 */

/**
 * Firestore document -> app type mapping.
 * toSessionUser() builds the SessionUser stored in auth context.
 * Important: batch must be mapped here or Profile page shows blank Batch.
 */

import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

import type { Role, SessionUser, UserProfile } from "@/lib/types";
import { cleanSectionLabel } from "@/lib/utils";

/** Normalize Firestore Timestamp / Date / number / string into a JS Date. */
export function toDate(value: unknown): Date | null {
  // Handle the three shapes we actually store: Date, epoch ms, ISO string.
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  // Firestore Timestamp has a .toDate() method.
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === "function") return fn.call(value);
  }
  return null;
}

/** Human-readable relative time for activity logs ("Just now", "3 min ago", ...). */
export function timeAgo(value: unknown): string {
  const date = toDate(value);
  if (!date) return "—";
  // Work in seconds so thresholds (60s, 60m, 24h, 30d) stay readable.
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Render a timestamp as IST HH:mm. */
export function formatTime(value: unknown): string {
  const date = toDate(value);
  if (!date) return "—";
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Display title shown under the user's name in the sidebar/topbar. */
export function roleTitle(role: Role, profile: Partial<UserProfile>): string {
  const section = profile.sectionName
    ? ` · ${cleanSectionLabel(profile.sectionName)}`
    : profile.rollNumber
      ? ` · Roll ${profile.rollNumber}`
      : "";
  switch (role) {
    case "admin":
      return "Platform Administrator";
    case "hod":
      return `Head of Department${profile.branchName ? ` · ${profile.branchName}` : ""}`;
    case "tg":
      return `Teacher Guardian${profile.branchName ? ` · ${profile.branchName}` : ""}`;
    case "cr":
      return `Class Representative${section}`;
    case "student":
      return `Student${section}`;
    case "parent":
      return `Parent / Guardian${profile.linkedStudentName ? ` · ${profile.linkedStudentName}` : ""}`;
    default:
      return role;
  }
}

/**
 * users/{uid} -> SessionUser held in auth context.
 * Every new field needed by the UI must be added here or it stays invisible.
 */
export function toSessionUser(uid: string, data: DocumentData): SessionUser {
  const role = (data.role as Role) ?? "student";
  const profile: SessionUser = {
    uid,
    name: String(data.name ?? "Unnamed"),
    username: String(data.username ?? ""),
    role,
    email: String(data.email ?? ""),
    status: data.status === "inactive" ? "inactive" : "active",
    mustChangePassword: Boolean(data.mustChangePassword),
    collegeId: data.collegeId ?? undefined,
    collegeName: data.collegeName ?? undefined,
    branchId: data.branchId ?? undefined,
    branchName: data.branchName ?? undefined,
    classId: data.classId ?? undefined,
    sectionId: data.sectionId ?? undefined,
    sectionName: data.sectionName ?? undefined,
    linkedStudentId: data.linkedStudentId ?? undefined,
    linkedStudentName: data.linkedStudentName ?? undefined,
    rollNumber: data.rollNumber ?? undefined,
    // Batch must be mapped here or the Profile page shows a blank Batch.
    batch: data.batch ? String(data.batch) : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
  profile.title = roleTitle(role, profile);
  return profile;
}

// Helper function `docToStudent`.
export function docToStudent(snap: QueryDocumentSnapshot<DocumentData>) {
  const data = snap.data();
  return {
    id: snap.id,
    name: String(data.name ?? ""),
    rollNumber: String(data.rollNumber ?? ""),
    username: String(data.username ?? data.rollNumber ?? ""),
    sectionId: String(data.sectionId ?? ""),
    classId: String(data.classId ?? ""),
    branchId: String(data.branchId ?? ""),
    collegeId: String(data.collegeId ?? ""),
    userId: String(data.userId ?? ""),
    status: data.status === "inactive" ? "inactive" : "active",
    createdAt: data.createdAt,
  };
}
