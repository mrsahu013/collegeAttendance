"use client";


/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-parent.ts
 */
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

  const classRef = useMemo(
    () =>
      sectionLive.data?.classId
        ? doc(db, "classes", sectionLive.data.classId)
        : null,
    [sectionLive.data],
  );
  const classLive = useLiveDoc(classRef, (snap) =>
    snap.exists()
      ? { id: snap.id, semester: Number(snap.data().semester ?? 1) }
      : null,
  );
  const currentSemester = classLive.data?.semester ?? 1;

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
  // currentSemester arrives from the class document after the attendance query has
  // already subscribed. Filtering inside the mapper would freeze the first (default)
  // semester value, so recompute here whenever either input changes.
  const attendance = useMemo(
    () =>
      attendanceLive.data?.filter(
        (doc) => (doc.semester ?? currentSemester) === currentSemester,
      ) ?? [],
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
