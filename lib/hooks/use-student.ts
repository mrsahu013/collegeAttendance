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

  const sectionRef = useMemo(
    () => (student ? doc(db, "sections", student.sectionId) : null),
    [student],
  );
  const sectionLive = useLiveDoc(sectionRef, (snap) =>
    snap.exists() ? mapSection(snap.id, snap.data()) : null,
  );

  const attendanceQuery = useMemo(
    () =>
      student
        ? query(
            collection(db, "attendance"),
            where("sectionId", "==", student.sectionId),
            orderBy("date", "desc"),
            limit(180),
          )
        : null,
    [student],
  );
  const attendanceLive = useLiveQuery(attendanceQuery, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())),
  );

  return {
    student,
    section: sectionLive.data,
    attendance: attendanceLive.data ?? [],
    loading: studentLive.loading || sectionLive.loading || attendanceLive.loading,
    error: studentLive.error || sectionLive.error || attendanceLive.error,
  };
}
