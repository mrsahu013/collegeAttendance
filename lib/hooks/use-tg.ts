"use client";

/**
 * TG dashboard data hook — SUPABASE VERSION.
 * Data is scoped to the TG's ASSIGNED sections only (branch-wide
 * semester caused a bug where assigned attendance was hidden).
 *
 * FIREBASE ROLLBACK NOTE: the Firestore `tgUids array-contains` query and
 * chunked `in` queries are in git history before this migration; switch the
 * imports back to @/lib/firebase/client and @/lib/firebase/hooks to restore.
 */
import { useMemo } from "react";

import { useLiveRow, useLiveTable } from "@/lib/supabase/hooks";
import type { SessionUser } from "@/lib/types";
// ./mappers is the compatibility re-export of @/lib/supabase/mappers; it keeps
// the legacy field names the page expects (see the note in that file).
import {
  mapAttendance, mapClass, mapSection, mapStudent, mapUser,
} from "./mappers";

// Firestore allowed at most 30 values in an "in" filter, which is why the old
// version chunked section ids (IN_CHUNK_SIZE = 30). Supabase has no such limit
// and useLiveTable subscribes to the whole table, so scoping happens in useMemo
// below; the set of assigned section ids is still the single source of truth.

// React hook `useTgData` (state/lifecycle logic).
export function useTgData(user: SessionUser | null) {
  const sectionsLive = useLiveTable("sections", mapSection);
  const sections = useMemo(
    () => (sectionsLive.data ?? []).filter(
      (section) => (user ? section.tgUids.includes(user.uid) : false),
    ),
    [sectionsLive.data, user],
  );
  const sectionIds = useMemo(() => sections.map((section) => section.id), [sections]);
  const assignedIds = useMemo(() => new Set(sectionIds), [sectionIds]);

  const allStudentsLive = useLiveTable("students", mapStudent);
  const students = useMemo(
    () => [...(allStudentsLive.data ?? [])]
      .filter((student) => assignedIds.has(student.sectionId))
      .sort((a, b) =>
        a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }),
      ),
    [allStudentsLive.data, assignedIds],
  );

  const allUsersLive = useLiveTable("users", mapUser);
  const users = useMemo(
    () => [...(allUsersLive.data ?? [])].filter(
      (account) => (account.sectionId ? assignedIds.has(account.sectionId) : false),
    ),
    [allUsersLive.data, assignedIds],
  );

  const branchId = user?.branchId ?? null;
  const branchLive = useLiveRow("branches", branchId, (row) => String(row.code ?? ""));
  const branchCode = branchLive.data ?? "";

  const classesLive = useLiveTable(
    "classes",
    mapClass,
    branchId ? { column: "branch_id", value: branchId } : undefined,
    [branchId],
  );

  const allAttendanceLive = useLiveTable("attendance", mapAttendance);
  const attendance = useMemo(
    () => [...(allAttendanceLive.data ?? [])]
      .filter((doc) => assignedIds.has(doc.sectionId))
      .sort((a, b) => b.date.localeCompare(a.date)),
    [allAttendanceLive.data, assignedIds],
  );

  return {
    sections,
    branchCode,
    classes: classesLive.data ?? [],
    students,
    users,
    crs: users.filter((account) => account.role === "cr"),
    attendance,
    loading:
      sectionsLive.loading ||
      allStudentsLive.loading ||
      allUsersLive.loading ||
      allAttendanceLive.loading ||
      classesLive.loading ||
      branchLive.loading,
    error:
      sectionsLive.error ||
      allStudentsLive.error ||
      allUsersLive.error ||
      allAttendanceLive.error ||
      classesLive.error ||
      branchLive.error,
  };
}
