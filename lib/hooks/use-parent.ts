"use client";

/**
 * Parent dashboard data hook — SUPABASE VERSION.
 * FIREBASE ROLLBACK NOTE: the Firestore version (doc refs + useLiveDoc/useLiveQuery)
 * is in git history before this migration; switch the imports back to
 * @/lib/firebase/client and @/lib/firebase/hooks to restore it.
 */
import { useMemo } from "react";

import { useLiveRow, useLiveTable } from "@/lib/supabase/hooks";
import type { SessionUser } from "@/lib/types";
// ./mappers is the compatibility re-export of @/lib/supabase/mappers; it keeps
// the legacy field names the page expects (see the note in that file).
import {
  mapAttendance, mapClass, mapSection, mapStudent,
} from "./mappers";

/** Read-only data for a parent/guardian account linked to one student. */
export function useParentData(user: SessionUser | null) {
  const linkedStudentId = user?.linkedStudentId ?? null;
  const studentLive = useLiveRow("students", linkedStudentId, mapStudent);

  const sectionId = studentLive.data?.sectionId ?? null;
  const sectionLive = useLiveRow("sections", sectionId, mapSection);

  const classId = sectionLive.data?.classId ?? null;
  const classLive = useLiveRow("classes", classId, mapClass);
  const currentSemester = classLive.data?.semester ?? 1;

  const attendanceLive = useLiveTable(
    "attendance",
    mapAttendance,
    sectionId ? { column: "section_id", value: sectionId } : undefined,
    [sectionId],
  );

  // The current semester arrives with the class row after the attendance
  // subscription is already open. Filtering inside the mapper would freeze the
  // first (default) semester, so recompute here whenever either input changes.
  const attendance = useMemo(
    () => [...(attendanceLive.data ?? [])]
      .filter((doc) => (doc.semester ?? currentSemester) === currentSemester)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 180),
    [attendanceLive.data, currentSemester],
  );

  return {
    student: studentLive.data,
    section: sectionLive.data,
    attendance,
    loading: studentLive.loading || sectionLive.loading || classLive.loading || attendanceLive.loading,
    error: studentLive.error || sectionLive.error || classLive.error || attendanceLive.error,
  };
}
