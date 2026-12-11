"use client";

/**
 * CR dashboard data hook — SUPABASE VERSION.
 * Supplies section, students, today's attendance, history, range and
 * semester from the live class row.
 *
 * FIREBASE ROLLBACK NOTE: the Firestore query/doc-ref version is in git history
 * before this migration; switch back to @/lib/firebase/client
 * and @/lib/firebase/hooks to restore it.
 */
import { useMemo } from "react";

import { useLiveRow, useLiveTable } from "@/lib/supabase/hooks";
import type { AttendanceDoc, SessionUser } from "@/lib/types";
// ./mappers is the compatibility re-export of @/lib/supabase/mappers; it keeps
// the legacy field names the page expects (see the note in that file).
import {
  mapAttendance, mapClass, mapHistory, mapPeriod, mapSection, mapStudent, mapUser,
} from "./mappers";

// React hook `useCrData` (state/lifecycle logic).
export function useCrData(user: SessionUser | null, date: string, periodId = "") {
  const sectionId = user?.sectionId ?? null;

  const sectionLive = useLiveRow("sections", sectionId, mapSection);

  const studentsLive = useLiveTable(
    "students",
    mapStudent,
    sectionId ? { column: "section_id", value: sectionId } : undefined,
    [sectionId],
  );
  const students = useMemo(
    () => [...(studentsLive.data ?? [])].sort((a, b) =>
      a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }),
    ),
    [studentsLive.data],
  );

  // Attendance documents keep the composite id used by the Firestore version.
  const attendanceId = sectionId && date
    ? `${sectionId}_${date}${periodId ? `_${periodId}` : ""}`
    : null;
  const attendanceLive = useLiveRow("attendance", attendanceId, mapAttendance);

  const periodsLive = useLiveTable(
    "periods",
    mapPeriod,
    sectionId ? { column: "section_id", value: sectionId } : undefined,
    [sectionId],
  );
  const periods = useMemo(
    () => [...(periodsLive.data ?? [])].sort((a, b) =>
      a.order - b.order || a.name.localeCompare(b.name),
    ),
    [periodsLive.data],
  );

  const historyLive = useLiveTable(
    "attendance_history",
    mapHistory,
    sectionId ? { column: "section_id", value: sectionId } : undefined,
    [sectionId],
  );
  const history = useMemo(
    () => [...(historyLive.data ?? [])]
      .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))
      .slice(0, 40),
    [historyLive.data],
  );

  const rangeLive = useLiveTable(
    "attendance",
    mapAttendance,
    sectionId ? { column: "section_id", value: sectionId } : undefined,
    [sectionId],
  );
  const range = useMemo(
    () => [...(rangeLive.data ?? [])]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 120),
    [rangeLive.data],
  );

  const usersLive = useLiveTable("users", mapUser);
  const classesLive = useLiveTable("classes", mapClass);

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
    periods,
    students,
    attendance: attendanceLive.data && inSemester(attendanceLive.data)
      ? attendanceLive.data
      : null,
    history,
    range: range.filter(inSemester),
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
