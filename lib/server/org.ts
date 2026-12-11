/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/org.ts
 */

/**
 * Organization lookup helpers.
 * getSectionContext() resolves section -> class -> branch/batch/semester.
 * Returns classDoc so callers can reuse it instead of re-fetching.
 */

import type { DocumentData } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { ApiError } from "./auth";

export interface OrgContext {
  collegeId: string;
  collegeName: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  batch: string;
  classId: string;
  className: string;
  classDoc: DocumentData;
  sectionId: string;
  sectionName: string;
  section: DocumentData;
}

// Loader/getter: reads and returns data for `getCollege`.
export async function getCollege(collegeId: string) {
  const snap = await adminDb().doc(`colleges/${collegeId}`).get();
  if (!snap.exists) throw new ApiError("College not found.", 404);
  return { id: snap.id, ...snap.data() } as DocumentData & { id: string };
}

// Loader/getter: reads and returns data for `getBranch`.
export async function getBranch(branchId: string) {
  const snap = await adminDb().doc(`branches/${branchId}`).get();
  if (!snap.exists) throw new ApiError("Branch not found.", 404);
  return { id: snap.id, ...snap.data() } as DocumentData & { id: string };
}

// Loader/getter: reads and returns data for `getSection`.
export async function getSection(sectionId: string) {
  const snap = await adminDb().doc(`sections/${sectionId}`).get();
  if (!snap.exists) throw new ApiError("Section not found.", 404);
  return { id: snap.id, ...snap.data() } as DocumentData & { id: string };
}

// Loader/getter: reads and returns data for `getClass`.
export async function getClass(classId: string) {
  const snap = await adminDb().doc(`classes/${classId}`).get();
  if (!snap.exists) throw new ApiError("Class not found.", 404);
  return { id: snap.id, ...snap.data() } as DocumentData & { id: string };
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
