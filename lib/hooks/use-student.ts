"use client";

/**
 * Student dashboard data hook — SUPABASE VERSION.
 * FIREBASE ROLLBACK NOTE: old Firestore version is in git history before this
 * migration; switch imports back to @/lib/firebase/hooks to restore it.
 */
import { useMemo } from "react";

import { useLiveRow, useLiveTable } from "@/lib/supabase/hooks";
import {
  mapAttendance, mapClass, mapSection, mapStudent,
} from "@/lib/supabase/mappers";
import type { SessionUser } from "@/lib/types";

export function useStudentData(user: SessionUser | null) {
  // Find the student record linked to this auth user (roll number or linked id).
  const students = useLiveTable("students", mapStudent, undefined, [user?.uid]);
  const student = useMemo(
    () => (students.data ?? []).find(
      (s) => s.rollNumber?.toLowerCase() === (user?.rollNumber ?? "").toLowerCase()
        || s.id === user?.linkedStudentId,
    ) ?? null,
    [students.data, user?.rollNumber, user?.linkedStudentId],
  );

  const sectionId = student?.sectionId ?? user?.sectionId ?? null;
  const sectionLive = useLiveRow("sections", sectionId, mapSection);
  const classLive = useLiveRow("classes", sectionLive.data?.classId, mapClass);
  const branch = useLiveRow("branches", user?.branchId ?? null, (r) => ({
    code: String(r.code ?? ""),
  }));
  const branchCode = branch.data?.code ?? "";

  const currentSemester = classLive.data?.semester ?? 1;
  const attendanceLive = useLiveTable("attendance", mapAttendance,
    sectionId ? { column: "section_id", value: sectionId } : undefined, [sectionId]);

  // Semester filter in useMemo (never inside the mapper) — same as Firebase version.
  const attendance = useMemo(
    () => (attendanceLive.data ?? []).filter(
      (doc) => (doc.semester ?? currentSemester) === currentSemester,
    ),
    [attendanceLive.data, currentSemester],
  );

  return {
    student,
    section: sectionLive.data,
    branchCode,
    semester: currentSemester,
    attendance,
    loading: students.loading || sectionLive.loading || classLive.loading
      || branch.loading || attendanceLive.loading,
    error: students.error || sectionLive.error || classLive.error
      || branch.error || attendanceLive.error,
  };
}
