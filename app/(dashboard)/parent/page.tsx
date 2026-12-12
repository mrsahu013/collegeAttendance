"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/parent/page.tsx
 */
/**
 * Parent dashboard (read-only).
 * Shows the linked child's attendance and summary; no edit controls.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarCheck,
  CalendarDays,
  FileText,
  TrendingUp,
  Users,
} from "lucide-react";

import { AttendanceBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { formatISODate } from "@/lib/utils";
import { studentPercentage } from "@/lib/hooks/mappers";
import { useParentData } from "@/lib/hooks/use-parent";
import type { AttendanceStatus } from "@/lib/types";

const statusLabel: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  unmarked: "Unmarked",
};

// Helper function `ParentPage`.
export default function ParentPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const { user } = useAuth();
  const { settings } = usePlatformSettings();
  const { student, section, attendance, loading, error } = useParentData(user);

  const statuses = React.useMemo(() => {
    const rows: Array<{ date: string; status: AttendanceStatus }> = [];
    if (!student) return rows;
    for (const doc of attendance) {
      const status = doc.records[student.id];
      if (status) rows.push({ date: doc.date, status });
    }
    return rows;
  }, [attendance, student]);

  const percent = studentPercentage(statuses.map((row) => row.status));
  const marked = statuses.filter((row) => row.status !== "unmarked").length;
  const present = statuses.filter((row) => row.status === "present" || row.status === "late").length;
  const absent = statuses.filter((row) => row.status === "absent").length;

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading your child's records" description="Fetching live attendance…" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (error) {
    return <EmptyState icon={CalendarCheck} title="Could not load records" description={error} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Parent / Guardian · read only"
        title={tab === "records" ? "Attendance records" : tab === "reports" ? "Summary" : "My child's attendance"}
        description="A read-only view of the same live record your child's CR maintains."
      />

      {!student ? (
        <EmptyState
          icon={Users}
          title="No child linked"
          description="Ask the HOD or TG to link a parent account to your child's student record."
        />
      ) : (
        <>
          {tab === "overview" ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <StatCard label="Child" value={student.name} icon={Users} />
                <StatCard label="Roll number" value={student.rollNumber} icon={FileText} tone="sky" />
                <StatCard label="Batch" value={student.batch ?? "—"} icon={CalendarDays} tone="violet" />
                <StatCard label="Section" value={section?.name ?? "—"} icon={CalendarDays} tone="violet" />
                <StatCard label="Attendance" value={`${percent}%`} icon={TrendingUp} tone={percent < settings.attendanceAlert ? "danger" : "success"} />
              </div>

              {percent < settings.attendanceAlert && marked > 0 ? (
                <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-500/10 p-4">
                  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
                  <div>
                    <p className="text-sm font-semibold">Attendance needs attention</p>
                    <p className="text-xs text-muted-foreground">
                      Current attendance is {percent}%. The alert level is {settings.attendanceAlert}% and the
                      minimum is {settings.attendanceMinimum}%. Please encourage regular attendance.
                    </p>
                  </div>
                </div>
              ) : null}

              <Card>
                <CardHeader>
                  <CardTitle>Live status</CardTitle>
                  <CardDescription>Based on {marked} marked session{marked === 1 ? "" : "s"}.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap items-center gap-3">
                    <AttendanceBadge value={percent} showLabel />
                    <span className="text-xs text-muted-foreground">
                      {present} present · {absent} absent
                    </span>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : null}

          {tab === "records" ? (
            <Card>
              <CardHeader>
                <CardTitle>Daily records</CardTitle>
                <CardDescription>Newest first, from the shared section record.</CardDescription>
              </CardHeader>
              <CardContent>
                {statuses.length === 0 ? (
                  <EmptyState icon={CalendarCheck} title="No records yet" description="Attendance will appear once the CR marks a session." />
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
                      {statuses.map((row) => (
                        <TableRow key={row.date}>
                          <TableCell>{formatISODate(row.date)}</TableCell>
                          <TableCell>{statusLabel[row.status]}</TableCell>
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
                <CardTitle>Attendance summary</CardTitle>
                <CardDescription>Read-only totals across marked sessions.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatCard label="Present" value={present} icon={CalendarCheck} tone="success" />
                  <StatCard label="Absent" value={absent} icon={CalendarDays} tone="danger" />
                  <StatCard label="Marked days" value={marked} icon={FileText} tone="violet" />
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
