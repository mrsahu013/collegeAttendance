// lib/classProfile.js
// Client-safe helpers for class records (classes/{classId}).
//
// A class can exist before its CR account. Legacy classes are CR accounts
// where classId === the CR uid and only users/{uid} exists, so every helper
// falls back to the user profile when the class record is missing.
import { deptKeyFor } from "./roles";

export const classIdOf = (profile, uid) => profile?.classId || uid || "";

export const classIdForCr = (crData, uid) => crData?.classId || uid || "";

export const classLabel = (section) =>
  section ? `Section ${section}` : "Class";

// Merge classes/{classId} with the legacy users/{classId} profile into one
// object used by cards, summaries and the class workspace.
export function mergeClassProfile(classId, classDoc, userProfile) {
  const doc = classDoc || {};
  const user = userProfile || {};
  // Any user profile loaded as a fallback belongs to a legacy CR class
  // (classId === the CR uid), even if a partial class record now exists.
  const legacyCr = !!userProfile;
  const section = String(doc.section || user.section || "").trim();
  const deptKey =
    doc.deptKey ||
    user.deptKey ||
    deptKeyFor(
      doc.collegeName || user.collegeName || "",
      doc.branch || user.branch || "",
    );
  const crUid = doc.crUid || (legacyCr ? classId : "");

  return {
    classId,
    uid: classId,
    legacy: legacyCr,
    name: doc.name || classLabel(section),
    section,
    semester: Number(doc.semester || user.semester) || 1,
    deptKey,
    collegeName: doc.collegeName || user.collegeName || "",
    branch: doc.branch || user.branch || "",
    tgUid: doc.tgUid || user.tgUid || "",
    tgName: doc.tgName || user.tgName || "Unassigned",
    crUid: crUid || "",
    crName: doc.crName || user.crName || "",
    crRollNumber: doc.crRollNumber || user.crRollNumber || "",
    crUsername: doc.crUsername || user.username || "",
    crLoginEmail: doc.crLoginEmail || user.loginEmail || user.email || "",
    userId: user.userId || "",
    hasCr: !!crUid,
    createdBy: doc.createdBy || user.createdBy || "",
    createdAt: doc.createdAt || user.createdAt || 0,
  };
}

// True when this class is still backed by a legacy CR account record.
export const isLegacyClass = (classDoc, userProfile) =>
  !!userProfile && (!classDoc || !classDoc.crUid);
