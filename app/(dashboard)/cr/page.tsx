"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/cr/page.tsx
 */
/**
 * CR attendance page (main daily workflow).
 * - Mark Present/Absent per student (bulk actions available).
 * - Save only for today inside 08:00-15:00 IST.
 * - Offline draft support; 409 conflict shows refresh option.
 * Uses useCrData, useOfflineAttendance, lib/attendance-window.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CalendarCheck, History, Users } from "lucide-react";
import { toast } from "sonner";

import { AttendanceExport } from "@/components/cr/attendance-export";


import { AttendanceBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageHeader } from "@/components/dashboard/page-header";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiFetch } from "@/lib/api-client";
import { formatISODate } from "@/lib/utils";
import { isAttendanceOpen, kolkataNow } from "@/lib/attendance-window";
import { minutesToTime } from "@/lib/platform-settings";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { studentRows } from "@/lib/hooks/analytics";
import { useCrData } from "@/lib/hooks/use-cr";
import { useOfflineAttendance } from "@/lib/hooks/use-offline-attendance";
import { useAuth } from "@/lib/auth-context";
import type { AttendanceStatus } from "@/lib/types";

const statusLabel: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  unmarked: "Unmarked",
};

const DEFAULT_ATTENDANCE: AttendanceStatus = "present";

// Helper function `CrPage`.
export default function CrPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "attendance";
  const { user } = useAuth();
  const { settings } = usePlatformSettings();
  const windowLabel = `${minutesToTime(settings.attendanceStartMinutes)}–${minutesToTime(settings.attendanceEndMinutes)}`;
  const windowOverride = {
    startMinutes: settings.attendanceStartMinutes,
    endMinutes: settings.attendanceEndMinutes,
  };
  const [clock, setClock] = React.useState(() => kolkataNow());
  const date = clock.date;
  const windowOpen = isAttendanceOpen(clock, windowOverride) && !settings.markingPaused;
  const [periodId, setPeriodId] = React.useState("");
  const { section, students, attendance, history, range, users, classes, periods, semester, loading, error } =
    useCrData(user, date, periodId);

  const [localMarks, setLocalMarks] = React.useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = React.useState(false);
  const [sharedSaved, setSharedSaved] = React.useState(false);
  const [pendingSwitch, setPendingSwitch] = React.useState<{
    label: string;
    apply: () => void;
  } | null>(null);
  const { count: queuedCount, queue, flush } = useOfflineAttendance();
  const dirty = Object.keys(localMarks).length > 0;
  // Share tools unlock only after this section has a saved attendance record.
  const canShare = sharedSaved || Boolean(attendance);

  React.useEffect(() => {
    const timer = window.setInterval(() => setClock(kolkataNow()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    void flush();
    const onSynced = (event: Event) => {
      const synced = (event as CustomEvent<number>).detail;
      if (synced > 0) toast.success(`${synced} offline attendance save${synced === 1 ? "" : "s"} synced`);
    };
    window.addEventListener("attendance-queue-synced", onSynced);
    return () => window.removeEventListener("attendance-queue-synced", onSynced);
  }, [flush]);

  React.useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const switchView = (label: string, apply: () => void) => {
    if (!dirty) {
      apply();
      return;
    }
    setPendingSwitch({ label, apply });
  };

  const statusFor = (studentId: string): AttendanceStatus => {
    const recorded = attendance?.records[studentId];
    // CR sheets are present/absent only. Legacy "unmarked" or "late" records
    // are shown as present so every student starts with a definite mark.
    const base: AttendanceStatus =
      recorded === "absent" ? "absent" : DEFAULT_ATTENDANCE;
    return localMarks[studentId] ?? base;
  };

  const markAll = (status: "present" | "absent") => {
    setLocalMarks(Object.fromEntries(students.map((student) => [student.id, status])));
  };

  const presentStudents = students.filter((student) => statusFor(student.id) === "present");
  const absentStudents = students.filter((student) => statusFor(student.id) === "absent");
  const className = section ? (classes.find((c) => c.id === section.classId)?.name ?? "Class") : "Class";
  const sectionName = section?.name ?? "Section";
  // Class and section can share the same name (e.g. "D"); show it only once.
  const classWithSection = [className, sectionName]
    .filter((value, index, all) => Boolean(value) && all.indexOf(value) === index)
    .join(" · ");
  const branchName = user?.branchName ?? "";
  const tgName =
    (section?.tgUids ?? [])
      .map((uid) => users.find((u) => u.uid === uid)?.name)
      .filter(Boolean)
      .join(", ") || "—";
  const attendanceExportData = {
    branchName,
    batch: section?.batch ?? user?.batch ?? "",
    classWithSection,
    date,
    presentCount: presentStudents.length,
    absentCount: absentStudents.length,
    total: students.length,
    tgName,
    present: presentStudents.map((s) => ({ name: s.name, rollNumber: s.rollNumber })),
    absent: absentStudents.map((s) => ({ name: s.name, rollNumber: s.rollNumber })),
  };

  const reportRange = React.useMemo(
    () => range.filter((doc) => (periodId ? doc.periodId === periodId : !doc.periodId)),
    [range, periodId],
  );
  const rows = React.useMemo(() => studentRows(students, reportRange), [students, reportRange]);

  if (loading && !section) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading workspace" description="Fetching live attendance…" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (error) {
    return <EmptyState icon={CalendarCheck} title="Could not load attendance" description={error} />;
  }

  const save = async () => {
    if (!windowOpen) {
      toast.error(
        settings.markingPaused
          ? "Attendance marking is temporarily paused by the administrator."
          : `Attendance can only be marked between ${minutesToTime(settings.attendanceStartMinutes)} and ${minutesToTime(settings.attendanceEndMinutes)}.`,
      );
      return;
    }
    const changes: Record<string, AttendanceStatus> = {};
    for (const student of students) {
      changes[student.id] = statusFor(student.id);
    }
    if (Object.keys(changes).length === 0) {
      toast.info("No students in this section to mark.");
      return;
    }

    setSaving(true);
    try {
      const result = await apiFetch<{ ok: boolean; changed: number }>("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          sectionId: section?.id ?? user?.sectionId ?? "",
          date,
          periodId,
          changes,
        }),
      });
      toast.success(`Saved ${result.changed} attendance updates`);
      setLocalMarks({});
      setSharedSaved(true);
    } catch (error) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queue({ sectionId: section?.id ?? user?.sectionId ?? "", date, periodId, changes });
        setLocalMarks({});
        setSharedSaved(true);
        toast.warning("Saved offline — will sync automatically when you are back online.");
      } else {
        toast.error(error instanceof Error ? error.message : "Could not save attendance.");
      }
    } finally {
      setSaving(false);
    }
  };

  const heading =
    tab === "students"
      ? "Students"
      : tab === "history"
        ? "Attendance history"
        : tab === "reports"
          ? "Reports & analytics"
          : "Shared attendance";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Class Representative"
        title={heading}
        description={
          tab === "attendance"
            ? "One live record for the whole section. Every assigned CR sees and edits the same marks."
            : undefined
        }
        actions={
          tab === "attendance" ? (
            <>
              <span className="inline-flex h-9 items-center rounded-lg border px-3 text-sm">
                {formatISODate(date)}
              </span>
              <span className="inline-flex h-9 items-center rounded-lg border border-primary/30 bg-primary/5 px-3 text-xs font-semibold text-primary">
                Sem {semester}
              </span>
              <span
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${
                  windowOpen
                    ? "border-emerald-300 bg-emerald-500/10 text-emerald-700"
                    : "border-rose-300 bg-rose-500/10 text-rose-700"
                }`}
              >
                <span
                  className={`size-2 rounded-full ${
                    windowOpen ? "animate-pulse bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                {windowOpen ? `Time in · ${clock.time}` : `Time out · ${clock.time}`}
              </span>
              {queuedCount > 0 ? (
                <Button
                  variant="outline"
                  onClick={async () => {
                    const synced = await flush();
                    if (synced > 0) toast.success(`${synced} offline save${synced === 1 ? "" : "s"} synced`);
                  }}
                >
                  Sync {queuedCount}
                </Button>
              ) : null}
              <Button onClick={save} disabled={saving || !section || !windowOpen}>
                {saving ? <CalendarCheck className="size-4 animate-spin" /> : <CalendarCheck className="size-4" />}
                Save attendance
              </Button>
            </>
          ) : undefined
        }
      />

      {tab === "attendance" ? (
        <>
          {section ? null : (
            <EmptyState icon={CalendarCheck} title="No section assigned" description="Your account is not attached to a section yet." />
          )}

          {section ? (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>
                    {section.name} · {formatISODate(date)}
                    {periodId ? ` · ${periods.find((period) => period.id === periodId)?.name ?? periodId}` : " · Full day"}
                  </CardTitle>
                  <CardDescription>
                    Sem {semester} · {section?.batch ? `Batch ${section.batch} · ` : ""}Live shared record · v{attendance?.version ?? 1} · {attendance ? `last updated by ${attendance.updatedByName}` : "not saved yet"}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      dirty
                        ? "border-amber-300 bg-amber-500/10 text-amber-700"
                        : "text-muted-foreground"
                    }`}
                  >
                    {dirty ? "Unsaved draft" : "No pending changes"}
                  </span>
                  <span className="rounded-full border px-3 py-1 text-xs font-semibold">
                    Present {presentStudents.length} · Absent {absentStudents.length}
                  </span>
                  {queuedCount > 0 ? (
                    <span className="rounded-full border border-amber-300 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700">
                      {queuedCount} queued offline
                    </span>
                  ) : null}
                  <span
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                      windowOpen ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    <span
                      className={`size-2 rounded-full ${
                        windowOpen ? "animate-pulse bg-emerald-500" : "bg-rose-500"
                      }`}
                    />
                    {windowOpen ? "Live" : "Closed"}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                {!windowOpen ? (
                  <div className="mb-3 rounded-lg border border-rose-300 bg-rose-500/10 px-3 py-2 text-xs text-rose-700">
                    <strong>Time out · {clock.time}</strong> —{" "}
                    {settings.markingPaused
                      ? "attendance marking is paused by the administrator."
                      : `attendance can only be marked between ${windowLabel} today. Marking is disabled.`}
                  </div>
                ) : null}
                {dirty ? (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
                    <span>
                      Changes are only a draft. Attendance is <strong>not marked</strong> until you click
                      &ldquo;Save attendance&rdquo;.
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => setLocalMarks({})}>
                      Discard changes
                    </Button>
                  </div>
                ) : null}
                {students.length === 0 ? (
                  <EmptyState icon={Users} title="No students in section" description="Ask your HOD to create the section roster." />
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Period</span>
                      {[
                        { id: "", label: "Full day" },
                        ...periods.map((period) => ({ id: period.id, label: period.name })),
                      ].map((option) => (
                        <button
                          key={option.id || "day"}
                          type="button"
                          onClick={() => {
                            if (periodId === option.id) return;
                            switchView(`Switch to ${option.label}`, () => {
                              setPeriodId(option.id);
                              setLocalMarks({});
                            });
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            periodId === option.id
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border text-muted-foreground hover:bg-accent"
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Bulk</span>
                      <button type="button" disabled={saving || !students.length || !windowOpen} onClick={() => markAll("present")}
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-500/10 disabled:opacity-50">
                        Mark all present
                      </button>
                      <button type="button" disabled={saving || !students.length || !windowOpen} onClick={() => markAll("absent")}
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-500/10 disabled:opacity-50">
                        Mark all absent
                      </button>
                    </div>
                    {students.map((student) => {
                      const status = statusFor(student.id);
                      return (
                        <div key={student.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${
                          status === "absent" ? "border-rose-300 bg-rose-500/5" : status === "present" ? "border-emerald-300 bg-emerald-500/5" : ""
                        }`}>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{student.name}</p>
                            <p className="text-[11px] text-muted-foreground">Roll {student.rollNumber}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {(["present", "absent"] as AttendanceStatus[]).map((option) => (
                              <button
                                key={option}
                                type="button"
                                disabled={saving || !windowOpen}
                                onClick={() =>
                        setLocalMarks((current) => ({
                          ...current,
                          // No unmarked state: clicking the active option switches to the other one.
                          [student.id]: status === "present" ? "absent" : "present",
                        }))
                      }
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                  status === option
                                    ? option === "present"
                                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      : "border-rose-400 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                    : "border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                                }`}
                              >
                                {status === option ? "✓ " : ""}
                                {statusLabel[option]}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <EmptyState icon={CalendarCheck} title="No section assigned" description="Your account is not attached to a section yet." />
          )}
          {section && canShare ? (
            <div className="rounded-xl border bg-card p-4">
              <div className="mb-3">
                <p className="text-sm font-semibold">Share attendance</p>
                <p className="text-xs text-muted-foreground">Download JPG, copy, or send present + absent list to WhatsApp.</p>
              </div>
              <AttendanceExport data={attendanceExportData} />
            </div>
          ) : null}
        </>
      ) : null}

      {tab === "students" ? (
        <Card>
          <CardHeader>
            <CardTitle>Section roster</CardTitle>
            <CardDescription>{students.length} students in the shared section.</CardDescription>
          </CardHeader>
          <CardContent>
            {students.length === 0 ? (
              <EmptyState icon={Users} title="No students yet" />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Roll number</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Batch</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.student.id}>
                      <TableCell className="font-medium">{row.student.rollNumber}</TableCell>
                      <TableCell>{row.student.name}</TableCell>
                      <TableCell>{row.student.batch ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <AttendanceBadge value={row.percent} showLabel />
                          <span className="text-[11px] text-muted-foreground">{row.present + row.late}/{row.marked} marked</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
                </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "history" ? (
        <Card>
          <CardHeader>
            <CardTitle>Attendance history</CardTitle>
            <CardDescription>Latest edits made to this section attendance.</CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <EmptyState icon={History} title="No history yet" description="Edits by CRs will be recorded here." />
            ) : (
              <ul className="space-y-3">
                {history.slice(0, 12).map((entry) => (
                  <li key={entry.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium">{entry.action} · {formatISODate(entry.date)}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {entry.actorName} · {entry.createdAt ? new Date(entry.createdAt as Date).toLocaleString() : "—"}
                      </p>
                    </div>
                    {entry.changes.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {entry.changes.map((change, index) => (
                          <span key={index} className="rounded-full border px-2.5 py-1 text-[11px]">
                            {change.studentName}: {change.from} → {change.to}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "reports" ? (
        <Card>
          <CardHeader>
            <CardTitle>Reports & analytics</CardTitle>
            <CardDescription>Per student and class level attendance for the selected period.</CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No data yet" description="Records will appear here once attendance is marked." />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Roll number</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Batch</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Attendance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.slice(0, 50).map((row) => (
                    <TableRow key={row.student.id}>
                      <TableCell className="font-medium">{row.student.rollNumber}</TableCell>
                      <TableCell>{row.student.name}</TableCell>
                      <TableCell>{row.student.batch ?? "—"}</TableCell>
                      <TableCell>{row.present + row.late}</TableCell>
                      <TableCell>{row.absent}</TableCell>
                      <TableCell>
                        <AttendanceBadge value={row.percent} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
                </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingSwitch)}
        onOpenChange={(open) => (open ? undefined : setPendingSwitch(null))}
        title={`${pendingSwitch?.label ?? "Discard draft?"}`}
        description="You have unsaved attendance changes. They will be discarded if you continue."
        confirmLabel="Discard and continue"
        onConfirm={() => {
          pendingSwitch?.apply();
          setPendingSwitch(null);
        }}
      />
    </div>
  );
}
