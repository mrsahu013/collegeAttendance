"use client";

/**
 * HOD dashboard data hook — SUPABASE VERSION.
 * Loads branch-wide sections/classes/teachers/students/attendance.
 * Page-level scoped* values narrow this by the selected semester.
 *
 * FIREBASE ROLLBACK NOTE: the Firestore query/doc-ref version (including the
 * weekly_reports query below) is in git history before this migration; switch
 * the imports back to @/lib/firebase/client and @/lib/firebase/hooks to restore.
 */
import { useMemo } from "react";

import { useLiveRow, useLiveTable } from "@/lib/supabase/hooks";
import type { SessionUser } from "@/lib/types";
// ./mappers is the compatibility re-export of @/lib/supabase/mappers; it keeps
// the legacy field names the page expects (see the note in that file).
import {
  mapAttendance, mapBranch, mapClass, mapSection, mapStudent, mapUser, mapWeeklyReport,
} from "./mappers";

// React hook `useWeeklyReports` (state/lifecycle logic).
export function useWeeklyReports(branchId: string | null) {
  const reportsLive = useLiveTable(
    "weekly_reports",
    mapWeeklyReport,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );
  const data = useMemo(
    () => [...(reportsLive.data ?? [])]
      .sort((a, b) => b.week.localeCompare(a.week))
      .slice(0, 8),
    [reportsLive.data],
  );
  return { data, loading: reportsLive.loading, error: reportsLive.error };
}

// React hook `useHodData` (state/lifecycle logic).
export function useHodData(user: SessionUser | null) {
  const branchId = user?.branchId ?? null;

  const branchLive = useLiveRow("branches", branchId, mapBranch);

  const usersLive = useLiveTable(
    "users",
    mapUser,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );

  const sectionsLive = useLiveTable(
    "sections",
    mapSection,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );

  const classesLive = useLiveTable(
    "classes",
    mapClass,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );

  const studentsLive = useLiveTable(
    "students",
    mapStudent,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );

  const attendanceLive = useLiveTable(
    "attendance",
    mapAttendance,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );
  const attendance = useMemo(
    () => [...(attendanceLive.data ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [attendanceLive.data],
  );

  const loading =
    branchLive.loading ||
    usersLive.loading ||
    sectionsLive.loading ||
    classesLive.loading ||
    studentsLive.loading ||
    attendanceLive.loading;

  const error =
    branchLive.error ||
    usersLive.error ||
    sectionsLive.error ||
    classesLive.error ||
    studentsLive.error ||
    attendanceLive.error;

  return {
    branch: branchLive.data,
    users: usersLive.data ?? [],
    sections: sectionsLive.data ?? [],
    classes: classesLive.data ?? [],
    students: studentsLive.data ?? [],
    attendance,
    loading,
    error,
  };
}
