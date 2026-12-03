"use client";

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
import type { SessionUser } from "@/lib/types";
import { mapAttendance, mapSection, mapStudent } from "./mappers";

export function useStudentData(user: SessionUser | null) {
  const studentQuery = useMemo(
    () =>
      user
        ? query(
            collection(db, "students"),
            where("userId", "==", user.uid),
            limit(1),
          )
        : null,
    [user],
  );
  const studentLive = useLiveQuery(studentQuery, (snap) =>
    snap.docs.map((d) => mapStudent(d.id, d.data())),
  );
  const student = studentLive.data?.[0] ?? null;

  const sectionId = student?.sectionId ?? null;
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
        ? query(collection(db, "attendance"), where("sectionId", "==", sectionId), orderBy("date", "desc"), limit(180))
        : null,
    [sectionId],
  );
  const attendanceLive = useLiveQuery(attendanceQuery, (snap) =>
    snap.docs
      .map((d) => mapAttendance(d.id, d.data()))
      .filter((doc) => (doc.semester ?? currentSemester) === currentSemester),
  );

  return {
    student,
    section: sectionLive.data,
    attendance: attendanceLive.data ?? [],
    loading:
      studentLive.loading ||
      sectionLive.loading ||
      classLive.loading ||
      attendanceLive.loading,
    error: studentLive.error || sectionLive.error || classLive.error || attendanceLive.error,
  };
}
