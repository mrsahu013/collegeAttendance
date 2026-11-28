"use client";

import { useMemo } from "react";
import { collection, limit, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveQuery } from "@/lib/firebase/hooks";
import type { SessionUser } from "@/lib/types";
import { mapAttendance, mapSection, mapStudent, mapUser } from "./mappers";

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
  const hasSections = sectionIds.length > 0;

  const studentsQuery = useMemo(
    () =>
      hasSections && sectionIds.length > 0
        ? query(collection(db, "students"), where("sectionId", "in", sectionIds))
        : null,
    [hasSections, sectionIds],
  );
  const studentsLive = useLiveQuery(studentsQuery, (snap) =>
    snap.docs.map((d) => mapStudent(d.id, d.data())),
  );

  const usersQuery = useMemo(
    () =>
      hasSections && sectionIds.length > 0
        ? query(collection(db, "users"), where("sectionId", "in", sectionIds))
        : null,
    [hasSections, sectionIds],
  );
  const usersLive = useLiveQuery(usersQuery, (snap) =>
    snap.docs.map((d) => mapUser(d.id, d.data())),
  );

  const attendanceQuery = useMemo(
    () =>
      hasSections && sectionIds.length > 0
        ? query(collection(db, "attendance"), where("sectionId", "in", sectionIds), limit(300))
        : null,
    [hasSections, sectionIds],
  );
  const attendanceLive = useLiveQuery(attendanceQuery, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())).sort((a, b) => b.date.localeCompare(a.date)),
  );

  return {
    sections,
    students: studentsLive.data ?? [],
    users: usersLive.data ?? [],
    crs: (usersLive.data ?? []).filter((account) => account.role === "cr"),
    attendance: attendanceLive.data ?? [],
    loading:
      sectionsLive.loading ||
      studentsLive.loading ||
      usersLive.loading ||
      attendanceLive.loading,
    error:
      sectionsLive.error ||
      studentsLive.error ||
      usersLive.error ||
      attendanceLive.error,
  };
}
