"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/hod/attendance/[id]/page.tsx
 */
/**
 * HOD attendance detail (read-only) + Excel export.
 * Route param id is the attendance doc id (sectionId_date[_periodId]).
 * Late is counted as present in the summary/export.
 */
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { collection, doc, query, where } from "firebase/firestore";
import { ArrowLeft, CalendarCheck, CheckCircle2, Download, XCircle } from "lucide-react";
import * as XLSX from "xlsx";

import { AttendanceBadge } from "@/components/dashboard/badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/firebase/client";
import { formatISODate } from "@/lib/utils";
import { useLiveDoc, useLiveQuery } from "@/lib/firebase/hooks";
import { mapAttendance, mapSection, mapStudent } from "@/lib/hooks/mappers";
import type { AttendanceStatus } from "@/lib/types";

// Helper function `HodAttendanceDetailPage`.
export default function HodAttendanceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const attendanceId = decodeURIComponent(String(params?.id ?? ""));

  const attendanceRef = React.useMemo(
    () => (attendanceId ? doc(db, "attendance", attendanceId) : null),
    [attendanceId],
  );
  const attendanceLive = useLiveDoc(attendanceRef, (snap) =>
    snap.exists() ? mapAttendance(snap.id, snap.data()) : null,
  );
  const attendance = attendanceLive.data;

  const sectionId = attendance?.sectionId ?? attendanceId.split("_")[0] ?? "";
  const date = attendance?.date ?? "";

  const sectionRef = React.useMemo(
    () => (sectionId ? doc(db, "sections", sectionId) : null),
    [sectionId],
  );
  const sectionLive = useLiveDoc(sectionRef, (snap) =>
    snap.exists() ? mapSection(snap.id, snap.data()) : null,
  );

  const studentsQuery = React.useMemo(
    () => (sectionId ? query(collection(db, "students"), where("sectionId", "==", sectionId)) : null),
    [sectionId],
  );
  const studentsLive = useLiveQuery(studentsQuery, (snap) =>
    snap.docs
      .map((d) => mapStudent(d.id, d.data()))
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })),
  );
  const students = studentsLive.data ?? [];

  const records = attendance?.records ?? {};
  const statusOf = (id: string): AttendanceStatus => {
    const v = records[id];
    return v === "present" || v === "absent" || v === "late" || v === "unmarked" ? v : "unmarked";
  };
  const present = students.filter((s) => statusOf(s.id) === "present" || statusOf(s.id) === "late");
  const absent = students.filter((s) => statusOf(s.id) === "absent");

  const loading = attendanceLive.loading || studentsLive.loading || sectionLive.loading;
  const sectionName = sectionLive.data?.name ?? sectionId;

  if (loading && !attendance) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const downloadExcel = () => {
    const rows = students.map((student) => {
      const status = statusOf(student.id);
      return {
        "Roll number": student.rollNumber,
        Name: student.name,
        Date: formatISODate(date),
        Semester: attendance?.semester ?? 1,
        Section: sectionName,
        Period: attendance?.periodName ?? "Full day",
        Status: status === "unmarked" ? "unmarked" : status,
        Present: status === "present" || status === "late" ? 1 : 0,
        Absent: status === "absent" ? 1 : 0,
      };
    });
    const totalMarked = present.length + absent.length;
    const summary = [
      { Metric: "Section", Value: sectionName },
      { Metric: "Date", Value: formatISODate(date) },
      { Metric: "Period", Value: attendance?.periodName ?? "Full day" },
      { Metric: "Present", Value: present.length },
      { Metric: "Absent", Value: absent.length },
      { Metric: "Total students", Value: students.length },
      { Metric: "Present %", Value: students.length ? Math.round((present.length / students.length) * 100) : 0 },
      { Metric: "Marked %", Value: students.length ? Math.round((totalMarked / students.length) * 100) : 0 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Students");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), "Summary");
    XLSX.writeFile(wb, `attendance_${sectionName.replace(/[^\w-]+/g, "_")}_${date || "session"}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => router.push("/hod?tab=reports")}>
          <ArrowLeft className="size-4" /> Back to reports
        </Button>
        <Button variant="outline" size="sm" onClick={downloadExcel} disabled={!students.length}>
          <Download className="size-4" /> Download Excel
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck className="size-4" /> {sectionName} · {formatISODate(date)}
            </CardTitle>
            <CardDescription>
              {attendance?.label ? `${attendance.label} · ` : attendance?.batch ? `Batch ${attendance.batch} · ` : ""}All students marked for this session · v{attendance?.version ?? 1} · {attendance?.updatedByName ? `last updated by ${attendance.updatedByName}` : "not saved yet"}
            </CardDescription>
          </div>
          <AttendanceBadge value={students.length ? Math.round((present.length / students.length) * 100) : 0} showLabel />
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Present" value={present.length} className="text-emerald-600" icon={<CheckCircle2 className="size-4" />} />
            <Stat label="Absent" value={absent.length} className="text-rose-600" icon={<XCircle className="size-4" />} />
            <Stat label="Total students" value={students.length} className="text-muted-foreground" />
          </div>

          {students.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No students in this section.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {students.map((student) => {
                const status = statusOf(student.id);
                const isPresent = status === "present" || status === "late";
                const isAbsent = status === "absent";
                return (
                  <div
                    key={student.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                      isAbsent ? "border-rose-300 bg-rose-500/5" : isPresent ? "border-emerald-300 bg-emerald-500/5" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{student.name}</p>
                      <p className="text-[11px] text-muted-foreground">Roll {student.rollNumber}</p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        isAbsent
                          ? "bg-rose-500/10 text-rose-600"
                          : isPresent
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isAbsent ? "Absent" : isPresent ? "Present" : "Unmarked"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Helper function `Stat`.
function Stat({ label, value, className, icon }: { label: string; value: number; className?: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {icon} {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold ${className ?? ""}`}>{value}</p>
    </div>
  );
}
