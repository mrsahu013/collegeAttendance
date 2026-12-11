"use client";



/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-cr.ts
 */
/**
 * CR dashboard data hook.
 * Supplies section, students, today's attendance, history, range and
 * semester from the live class document.
 */
import { useMemo } from "react";
import {
  collection,
  doc,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveDoc, useLiveQuery } from "@/lib/firebase/hooks";
import type { AttendanceDoc, SessionUser } from "@/lib/types";
import {
  mapAttendance,
  mapClass,
  mapHistory,
  mapPeriod,
  mapSection,
  mapStudent,
  mapUser,
} from "./mappers";

// React hook `useCrData` (state/lifecycle logic).
export function useCrData(user: SessionUser | null, date: string, periodId = "") {
  const sectionId = user?.sectionId ?? null;

  const sectionRef = useMemo(
    () => (sectionId ? doc(db, "sections", sectionId) : null),
    [sectionId],
  );
  const sectionLive = useLiveDoc(sectionRef, (snap) =>
    snap.exists() ? mapSection(snap.id, snap.data()) : null,
  );

  const studentsQuery = useMemo(
    () =>
      sectionId
        ? query(collection(db, "students"), where("sectionId", "==", sectionId))
        : null,
    [sectionId],
  );
  const studentsLive = useLiveQuery(studentsQuery, (snap) =>
    snap.docs
      .map((d) => mapStudent(d.id, d.data()))
      .sort((a, b) =>
        a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }),
      ),
  );

  const attendanceRef = useMemo(
    () =>
      sectionId && date
        ? doc(db, "attendance", `${sectionId}_${date}${periodId ? `_${periodId}` : ""}`)
        : null,
    [sectionId, date, periodId],
  );
  const attendanceLive = useLiveDoc(attendanceRef, (snap) =>
    snap.exists() ? mapAttendance(snap.id, snap.data()) : null,
  );

  const periodsQuery = useMemo(
    () =>
      sectionId
        ? query(collection(db, "periods"), where("sectionId", "==", sectionId))
        : null,
    [sectionId],
  );
  const periodsLive = useLiveQuery(periodsQuery, (snap) =>
    snap.docs
      .map((d) => mapPeriod(d.id, d.data()))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
  );

  const historyQuery = useMemo(
    () =>
      sectionId
        ? query(
            collection(db, "attendance_history"),
            where("sectionId", "==", sectionId),
            orderBy("createdAt", "desc"),
            limit(40),
          )
        : null,
    [sectionId],
  );
  const historyLive = useLiveQuery(historyQuery, (snap) =>
    snap.docs.map((d) => mapHistory(d.id, d.data())),
  );

  const rangeQuery = useMemo(
    () =>
      sectionId
        ? query(
            collection(db, "attendance"),
            where("sectionId", "==", sectionId),
            orderBy("date", "desc"),
            limit(120),
          )
        : null,
    [sectionId],
  );
  const rangeLive = useLiveQuery(rangeQuery, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())),
  );

  const usersLive = useLiveQuery(
    useMemo(() => query(collection(db, "users")), []),
    (snap) => snap.docs.map((d) => mapUser(d.id, d.data())),
  );

  const classesLive = useLiveQuery(
    useMemo(() => query(collection(db, "classes")), []),
    (snap) => snap.docs.map((d) => mapClass(d.id, d.data())),
  );

  const currentSemester = useMemo(() => {
    const cls = classesLive.data?.find(
      (item) => item.id === sectionLive.data?.classId,
    );
    return cls?.semester ?? 1;
  }, [classesLive.data, sectionLive.data]);

  const inSemester = (doc: AttendanceDoc) =>
    (doc.semester ?? currentSemester) === currentSemester;

  return {
    section: sectionLive.data,
    periods: periodsLive.data ?? [],
    students: studentsLive.data ?? [],
    attendance: attendanceLive.data && inSemester(attendanceLive.data)
      ? attendanceLive.data
      : null,
    history: historyLive.data ?? [],
    range: (rangeLive.data ?? []).filter(inSemester),
    users: usersLive.data ?? [],
    classes: classesLive.data ?? [],
    semester: currentSemester,
    loading:
      sectionLive.loading ||
      studentsLive.loading ||
      attendanceLive.loading ||
      historyLive.loading ||
      rangeLive.loading,
    // Periods are an optional enhancement. A missing rules deployment or
    // permission error there must never block the core shared attendance sheet.
    error:
      sectionLive.error ||
      studentsLive.error ||
      attendanceLive.error ||
      historyLive.error ||
      rangeLive.error,
  };
}
