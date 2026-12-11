/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/org.ts — SUPABASE VERSION.
 *
 * FIREBASE ROLLBACK NOTE:
 *   Firestore collections `colleges/{id}`, `branches/{id}`, `classes/{id}` and
 *   `sections/{id}` are now Postgres tables with snake_case columns. Restore
 *   the adminDb() version of this file from git to roll back. The returned
 *   objects still use the old camelCase Firestore keys so API routes are
 *   unchanged (classDoc remains a plain object with `.semester`).
 */

import { mapClass, mapSection } from "@/lib/supabase/mappers";
import { getRow, type Row } from "./db-helpers";
import { ApiError } from "./auth";

/** Loose document shape, matching Firestore's `DocumentData` used previously. */
type Doc = Record<string, any>;

export interface OrgContext {
  collegeId: string;
  collegeName: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  batch: string;
  classId: string;
  className: string;
  classDoc: Doc;
  sectionId: string;
  sectionName: string;
  section: Doc;
}

// Loader/getter: reads and returns data for `getCollege`.
export async function getCollege(collegeId: string) {
  const row = await getRow("colleges", "id", collegeId);
  if (!row) throw new ApiError("College not found.", 404);
  // colleges columns (id, name, code) already match the old document keys.
  return { ...row, id: String(row.id) } as Doc & { id: string };
}

// Loader/getter: reads and returns data for `getBranch`.
export async function getBranch(branchId: string) {
  const row = await getRow("branches", "id", branchId);
  if (!row) throw new ApiError("Branch not found.", 404);
  // snake_case `college_id` -> the camelCase key callers expect.
  return {
    ...row,
    id: String(row.id),
    collegeId: String(row.college_id ?? ""),
    name: String(row.name ?? ""),
    code: String(row.code ?? ""),
  } as Doc & { id: string };
}

// Loader/getter: reads and returns data for `getSection`.
export async function getSection(sectionId: string) {
  const row = await getRow("sections", "id", sectionId);
  if (!row) throw new ApiError("Section not found.", 404);
  // Keep both shapes: raw Postgres columns + camelCase (tgUids, crUids,
  // classId, collegeId, branchId) used by API routes.
  return { ...row, ...mapSection(row) } as Doc & { id: string };
}

// Loader/getter: reads and returns data for `getClass`.
export async function getClass(classId: string) {
  const row = await getRow("classes", "id", classId);
  if (!row) throw new ApiError("Class not found.", 404);
  return { ...row, ...mapClass(row) } as Doc & { id: string };
}

// Loader/getter: reads and returns data for `getSectionContext`.
export async function getSectionContext(sectionId: string): Promise<OrgContext> {
  const section = await getSection(sectionId);
  const [classDoc, branch, college] = await Promise.all([
    getClass(String(section.classId)),
    getBranch(String(section.branchId)),
    getCollege(String(section.collegeId)),
  ]);

  const className = String(classDoc.name ?? "Class");
  const sectionLabel = String(section.name ?? "");
  // Classes and sections often share a letter (e.g. "D"); avoid "D - D".
  const sectionName = className === sectionLabel ? className : `${className} - ${sectionLabel}`;

  return {
    collegeId: String(section.collegeId),
    collegeName: String(college.name ?? ""),
    branchId: String(section.branchId),
    branchName: String(branch.name ?? ""),
    branchCode: String(branch.code ?? ""),
    batch: String(section.batch ?? ""),
    classId: String(section.classId),
    className,
    // Reused by attendance saves so they do not read the class document twice.
    classDoc,
    sectionId,
    sectionName,
    section,
  };
}

// Loader/getter: reads and returns data for `getBranchContext`.
export async function getBranchContext(branchId: string) {
  const branch = await getBranch(branchId);
  const college = await getCollege(String(branch.collegeId));
  return {
    collegeId: String(branch.collegeId),
    collegeName: String(college.name ?? ""),
    branchId,
    branchName: String(branch.name ?? ""),
    branch,
    college,
  };
}
