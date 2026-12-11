"use client";



/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-hod.ts
 */
/**
 * HOD dashboard data hook.
 * Loads branch-wide sections/classes/teachers/students/attendance.
 * Page-level scoped* values narrow this by the selected semester.
 */
import { useMemo } from "react";
import { collection, limit, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveQuery } from "@/lib/firebase/hooks";
import type { SessionUser } from "@/lib/types";
import {
  mapAttendance,
  mapBranch,
  mapClass,
  mapSection,
  mapStudent,
  mapUser,
  mapWeeklyReport,
} from "./mappers";
import { doc } from "firebase/firestore";
import { useLiveDoc } from "@/lib/firebase/hooks";

// React hook `useWeeklyReports` (state/lifecycle logic).
export function useWeeklyReports(branchId: string | null) {
  const q = useMemo(
    () =>
      branchId
        ? query(
            collection(db, "weekly_reports"),
            where("branchId", "==", branchId),
            limit(50),
          )
        : null,
    [branchId],
  );
  return useLiveQuery(q, (snap) =>
    snap.docs
      .map((d) => mapWeeklyReport(d.id, d.data()))
      .sort((a, b) => b.week.localeCompare(a.week))
      .slice(0, 8),
  );
}

// React hook `useHodData` (state/lifecycle logic).
export function useHodData(user: SessionUser | null) {
  const branchId = user?.branchId ?? null;

  const branchRef = useMemo(
    () => (branchId ? doc(db, "branches", branchId) : null),
    [branchId],
  );
  const branchLive = useLiveDoc(branchRef, (snap) =>
    snap.exists() ? mapBranch(snap.id, snap.data()) : null,
  );

  const usersQuery = useMemo(
    () =>
      branchId
        ? query(collection(db, "users"), where("branchId", "==", branchId))
        : null,
    [branchId],
  );
  const usersLive = useLiveQuery(usersQuery, (snap) =>
    snap.docs.map((d) => mapUser(d.id, d.data())),
  );

  const sectionsQuery = useMemo(
    () =>
      branchId
        ? query(collection(db, "sections"), where("branchId", "==", branchId))
        : null,
    [branchId],
  );
  const sectionsLive = useLiveQuery(sectionsQuery, (snap) =>
    snap.docs.map((d) => mapSection(d.id, d.data())),
  );

  const classesQuery = useMemo(
    () =>
      branchId
        ? query(collection(db, "classes"), where("branchId", "==", branchId))
        : null,
    [branchId],
  );
  const classesLive = useLiveQuery(classesQuery, (snap) =>
    snap.docs.map((d) => mapClass(d.id, d.data())),
  );

  const studentsQuery = useMemo(
    () =>
      branchId
        ? query(collection(db, "students"), where("branchId", "==", branchId))
        : null,
    [branchId],
  );
  const studentsLive = useLiveQuery(studentsQuery, (snap) =>
    snap.docs.map((d) => mapStudent(d.id, d.data())),
  );

  const attendanceQuery = useMemo(
    () =>
      branchId
        ? query(collection(db, "attendance"), where("branchId", "==", branchId))
        : null,
    [branchId],
  );
  const attendanceLive = useLiveQuery(attendanceQuery, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())).sort((a, b) => b.date.localeCompare(a.date)),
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
    attendance: attendanceLive.data ?? [],
    loading,
    error,
  };
}
