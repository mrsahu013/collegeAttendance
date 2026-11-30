"use client";

import { useMemo } from "react";
import { collection, doc, limit, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveDoc, useLiveQuery } from "@/lib/firebase/hooks";
import type { SessionUser } from "@/lib/types";
import { mapAttendance, mapSection, mapStudent } from "./mappers";

/** Read-only data for a parent/guardian account linked to one student. */
export function useParentData(user: SessionUser | null) {
  const linkedStudentId = user?.linkedStudentId ?? null;
  const studentRef = useMemo(
    () => (linkedStudentId ? doc(db, "students", linkedStudentId) : null),
    [linkedStudentId],
  );
  const studentLive = useLiveDoc(studentRef, (snap) =>
    snap.exists() ? mapStudent(snap.id, snap.data()) : null,
  );

  const sectionId = studentLive.data?.sectionId ?? null;
  const sectionRef = useMemo(
    () => (sectionId ? doc(db, "sections", sectionId) : null),
    [sectionId],
  );
  const sectionLive = useLiveDoc(sectionRef, (snap) =>
    snap.exists() ? mapSection(snap.id, snap.data()) : null,
  );

  const attendanceQuery = useMemo(
    () =>
      sectionId
        ? query(collection(db, "attendance"), where("sectionId", "==", sectionId), limit(180))
        : null,
    [sectionId],
  );
  const attendanceLive = useLiveQuery(attendanceQuery, (snap) =>
    snap.docs
      .map((d) => mapAttendance(d.id, d.data()))
      .sort((a, b) => b.date.localeCompare(a.date)),
  );

  return {
    student: studentLive.data,
    section: sectionLive.data,
    attendance: attendanceLive.data ?? [],
    loading: studentLive.loading || sectionLive.loading || attendanceLive.loading,
    error: studentLive.error || sectionLive.error || attendanceLive.error,
  };
}
