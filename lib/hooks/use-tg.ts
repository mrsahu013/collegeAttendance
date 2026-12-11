"use client";



/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-tg.ts
 */
/**
 * TG dashboard data hook.
 * Data is scoped to the TG's ASSIGNED sections only (branch-wide
 * semester caused a bug where assigned attendance was hidden).
 */
import { useMemo } from "react";
import { collection, doc, limit, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveDoc, useLiveQueries, useLiveQuery } from "@/lib/firebase/hooks";
import type { SessionUser } from "@/lib/types";
import { mapAttendance, mapClass, mapSection, mapStudent, mapUser } from "./mappers";

// Firestore allows at most 30 values in an "in" filter. A teacher with more
// sections is rare today, but chunking keeps the dashboard correct as the
// platform grows.
const IN_CHUNK_SIZE = 30;

// Helper function `chunk`.
function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

// React hook `useTgData` (state/lifecycle logic).
export function useTgData(user: SessionUser | null) {
  const sectionsQuery = useMemo(
    () =>
      user
        ? query(collection(db, "sections"), where("tgUids", "array-contains", user.uid))
        : null,
    [user],
  );
  const sectionsLive = useLiveQuery(sectionsQuery, (snap) =>
    snap.docs.map((d) => mapSection(d.id, d.data())),
  );

  const sections = useMemo(() => sectionsLive.data ?? [], [sectionsLive.data]);
  const sectionIds = useMemo(() => sections.map((section) => section.id), [sections]);
  const sectionChunks = useMemo(() => chunk(sectionIds, IN_CHUNK_SIZE), [sectionIds]);

  const studentsQueries = useMemo(
    () =>
      sectionChunks.map((ids) =>
        query(collection(db, "students"), where("sectionId", "in", ids)),
      ),
    [sectionChunks],
  );
  const studentsLive = useLiveQueries(studentsQueries, (snap) =>
    snap.docs.map((d) => mapStudent(d.id, d.data())),
  );

  const usersQueries = useMemo(
    () =>
      sectionChunks.map((ids) =>
        query(collection(db, "users"), where("sectionId", "in", ids)),
      ),
    [sectionChunks],
  );
  const usersLive = useLiveQueries(usersQueries, (snap) =>
    snap.docs.map((d) => mapUser(d.id, d.data())),
  );

  const branchId = user?.branchId ?? null;
  const branchRef = useMemo(
    () => (branchId ? doc(db, "branches", branchId) : null),
    [branchId],
  );
  const branchLive = useLiveDoc(branchRef, (snap) =>
    snap.exists() ? String(snap.data().code ?? "") : "",
  );
  const branchCode = branchLive.data ?? "";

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

  const attendanceQueries = useMemo(
    () =>
      sectionChunks.map((ids) =>
        query(
          collection(db, "attendance"),
          where("sectionId", "in", ids),
          limit(300),
        ),
      ),
    [sectionChunks],
  );
  const attendanceLive = useLiveQueries(attendanceQueries, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())),
  );

  const students = useMemo(
    () =>
      [...(studentsLive.data ?? [])].sort((a, b) =>
        a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }),
      ),
    [studentsLive.data],
  );

  const attendance = useMemo(
    () =>
      [...(attendanceLive.data ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [attendanceLive.data],
  );

  return {
    sections,
    branchCode,
    classes: classesLive.data ?? [],
    students,
    users: usersLive.data ?? [],
    crs: (usersLive.data ?? []).filter((account) => account.role === "cr"),
    attendance,
    loading:
      sectionsLive.loading ||
      studentsLive.loading ||
      usersLive.loading ||
      attendanceLive.loading ||
      classesLive.loading ||
      branchLive.loading,
    error:
      sectionsLive.error ||
      studentsLive.error ||
      usersLive.error ||
      attendanceLive.error ||
      classesLive.error ||
      branchLive.error,
  };
}
