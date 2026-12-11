"use client";



/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-student.ts
 */
/**
 * Student dashboard data hook.
 * Loads student, section, live class semester, branch code and attendance.
 * Semester filter is applied in useMemo to avoid stale data in the mapper.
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
import type { SessionUser } from "@/lib/types";
import { mapAttendance, mapSection, mapStudent } from "./mappers";

// React hook `useStudentData` (state/lifecycle logic).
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
  // Query students by linkedStudentId / roll from the signed-in user.
  const studentLive = useLiveQuery(studentQuery, (snap) =>
    snap.docs.map((d) => mapStudent(d.id, d.data())),
  );
  const student = studentLive.data?.[0] ?? null;

  const sectionId = student?.sectionId ?? null;
  // section doc is the bridge from student -> class -> semester.
  const sectionRef = useMemo(
    () => (sectionId ? doc(db, "sections", sectionId) : null),
    [sectionId],
  );
  const sectionLive = useLiveDoc(sectionRef, (snap) =>
    snap.exists() ? mapSection(snap.id, snap.data()) : null,
  );

  // Live class doc: semester changes on promotion propagate automatically.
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

  const branchId = user?.branchId ?? null;
  const branchRef = useMemo(
    () => (branchId ? doc(db, "branches", branchId) : null),
    [branchId],
  );
  const branchLive = useLiveDoc(branchRef, (snap) =>
    snap.exists() ? String(snap.data().code ?? "") : "",
  );
  // Branch code is used in the attendance context label.
  const branchCode = branchLive.data ?? "";

  // Filter by semester in useMemo, never inside the row mapper,
  // otherwise stale records can disappear from the list.
  const currentSemester = classLive.data?.semester ?? 1;
  // Query only depends on sectionId, NOT on semester (avoids stale mapper bug).
  const attendanceQuery = useMemo(
    () =>
      sectionId
        ? query(collection(db, "attendance"), where("sectionId", "==", sectionId), orderBy("date", "desc"), limit(180))
        : null,
    [sectionId],
  );
  const attendanceLive = useLiveQuery(attendanceQuery, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())),
  );
  // Keep the semester filter outside the snapshot mapper: the query only depends on
  // sectionId, so a mapper that closes over currentSemester would keep filtering with
  // the initial default (1) even after the class document loads the real semester.
  const attendance = useMemo(
    () =>
      (attendanceLive.data ?? []).filter(
        (doc) => (doc.semester ?? currentSemester) === currentSemester,
      ),
    [attendanceLive.data, currentSemester],
  );

  return {
    student,
    section: sectionLive.data,
    branchCode,
    semester: currentSemester,
    attendance,
    loading:
      studentLive.loading ||
      sectionLive.loading ||
      classLive.loading ||
      branchLive.loading ||
      attendanceLive.loading,
    error:
      studentLive.error ||
      sectionLive.error ||
      classLive.error ||
      branchLive.error ||
      attendanceLive.error,
  };
}
