"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/student/page.tsx
 */
/**
 * Student dashboard (read-only).
 * Shows personal attendance, calendar, records and reports.
 * Batch and semester come from student/class data.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarCheck,
  CalendarDays,
  FileText,
  TrendingUp,
} from "lucide-react";

import { AttendanceBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useStudentData } from "@/lib/hooks/use-student";
import { formatISODate } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { monthMatrix } from "@/lib/hooks/analytics";
import type { AttendanceStatus } from "@/lib/types";

const statusMeta: Record<AttendanceStatus, { label: string; className: string }> = {
  present: { label: "Present", className: "bg-emerald-500/10 text-emerald-600" },
  absent: { label: "Absent", className: "bg-rose-500/10 text-rose-600" },
  late: { label: "Late", className: "bg-amber-500/10 text-amber-600" },
  unmarked: { label: "Unmarked", className: "bg-muted text-muted-foreground" },
};

// Helper function `StudentPage`.
export default function StudentPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const { user } = useAuth();
  const { settings } = usePlatformSettings();
  const { student, section, branchCode, semester, attendance, loading, error } = useStudentData(user);

  const myStatuses = React.useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    if (!student) return map;
    const weight: Record<AttendanceStatus, number> = {
      present: 3,
      late: 2,
      absent: 1,
      unmarked: 0,
    };
    for (const doc of attendance ?? []) {
      const status = doc.records[student.id];
      if (!status) continue;
      const current = map.get(doc.date);
      if (!current || weight[status] > weight[current]) map.set(doc.date, status);
    }
    return map;
  }, [attendance, student]);

  const percentageValue = React.useMemo(() => {
    if (!student) return 0;
    let present = 0;
    let marked = 0;
    for (const doc of attendance ?? []) {
      const status = doc.records[student.id];
      if (!status || status === "unmarked") continue;
      marked += 1;
      if (status === "present" || status === "late") present += 1;
    }
    return marked ? Math.round((present / marked) * 100) : 0;
  }, [attendance, student]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading student workspace" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (error) {
    return <EmptyState icon={CalendarCheck} title="Could not load your records" description={error} />;
  }

  const heading =
    tab === "calendar"
      ? "Attendance calendar"
      : tab === "records"
        ? "Attendance records"
        : tab === "reports"
          ? "Your reports"
          : "Your attendance";

  const statusTone = (status?: AttendanceStatus) => {
    const meta = status ? statusMeta[status] : statusMeta.unmarked;
    return (
      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${meta.className}`}>
        {status ? statusMeta[status].label : "—"}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student"
        title={heading}
        description={
          tab === "overview"
            ? "Your live attendance snapshot from the shared section record."
            : undefined
        }
      />

      {tab === "overview" ? (
        <>
          {!student ? (
            <EmptyState icon={CalendarCheck} title="No student profile found" description="Ask your HOD or CR to add you to a section." />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
                <StatCard label="Roll number" value={student.rollNumber} icon={FileText} />
                <StatCard label="Batch" value={student.batch ?? "—"} icon={CalendarDays} tone="violet" />
                <StatCard label="Semester" value={`Sem ${semester}`} icon={CalendarDays} tone="sky" />
                <StatCard
                  label="Section"
                  value={section?.name ? (branchCode ? `${branchCode}-${section.name}` : section.name) : "—"}
                  icon={CalendarDays}
                  tone="sky"
                />
                <StatCard label="Overall attendance" value={percentageValue ? `${percentageValue}%` : "—"} icon={TrendingUp} tone={percentageValue >= settings.attendanceExcellent ? "success" : percentageValue >= settings.attendanceAlert ? "warning" : "danger"} />
                <StatCard label="Sessions marked" value={String((attendance ?? []).length)} icon={CalendarCheck} tone="violet" />
              </div>
              <Card>
                <CardHeader>
                  <CardTitle>Live status</CardTitle>
                  <CardDescription>Your marks from the shared section record.</CardDescription>
                </CardHeader>
                <CardContent>
                  {(attendance ?? []).length === 0 ? (
                    <EmptyState icon={CalendarCheck} title="No session yet" description="Your CR will mark attendance for this section on the first class day." />
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <AttendanceBadge value={percentageValue} showLabel />
                      <span className="text-xs text-muted-foreground">based on {myStatuses.size} marked days</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </>
      ) : null}

      {tab === "calendar" ? (
        <StudentCalendar statuses={myStatuses} />
      ) : null}

      {tab === "records" ? (
        <Card>
          <CardHeader>
            <CardTitle>Your attendance records</CardTitle>
            <CardDescription>Latest shared section marks.</CardDescription>
          </CardHeader>
          <CardContent>
            {(attendance ?? []).length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No records yet" description="Marks will appear here after your first session." />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attendance.slice(0, 60).map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>{formatISODate(doc.date)}</TableCell>
                      <TableCell>{statusTone(doc.records[student?.id ?? ""])}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
                </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "reports" ? (
        <Card>
          <CardHeader>
            <CardTitle>Your reports</CardTitle>
            <CardDescription>Daily and weekly attendance analytics for your section.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Overall attendance is{" "}
              <span className="font-medium text-foreground">{percentageValue ? `${percentageValue}%` : "—"}</span> across{" "}
              {(attendance ?? []).length} recorded sessions.
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

// Helper function `StudentCalendar`.
function StudentCalendar({ statuses }: { statuses: Map<string, AttendanceStatus> }) {
  const now = new Date();
  const [viewDate, setViewDate] = React.useState({ year: now.getFullYear(), month: now.getMonth() });

  const cells = React.useMemo(
    () => monthMatrix(viewDate.year, viewDate.month),
    [viewDate],
  );

  const shift = (delta: number) => {
    const next = new Date(viewDate.year, viewDate.month + delta, 1);
    setViewDate({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Attendance calendar</CardTitle>
          <CardDescription>{monthMatrixLabel(viewDate)}</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shift(-1)} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-accent">←</button>
          <button type="button" onClick={() => setViewDate({ year: new Date().getFullYear(), month: new Date().getMonth() })} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-accent">Today</button>
          <button type="button" onClick={() => shift(1)} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-accent">→</button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="px-2 py-1">{day}</div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {cells.map((cell, index) => {
            if (!cell) return <div key={`empty-${index}`} />;
            const status = statuses.get(cell.date);
            return (
              <div
                key={cell.date}
                className={`flex min-h-16 flex-col items-center justify-center rounded-lg border py-1.5 text-xs font-medium ${
                  status === "present"
                    ? "border-emerald-200 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : status === "absent"
                      ? "border-rose-200 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : status === "late"
                        ? "border-amber-200 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : status === "unmarked"
                          ? "bg-muted/50 text-muted-foreground"
                          : "text-muted-foreground"
                }`}
              >
                <span>{cell.day}</span>
                {status ? <span className="mt-0.5 text-[10px] font-semibold uppercase">{statusMeta[status].label.slice(0, 2)}</span> : null}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-500" /> Present</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-500" /> Late</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-rose-500" /> Absent</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted-foreground" /> Unmarked</span>
        </div>
      </CardContent>
    </Card>
  );
}

// Helper function `monthMatrixLabel`.
function monthMatrixLabel(viewDate: { year: number; month: number }) {
  return new Date(viewDate.year, viewDate.month, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}
