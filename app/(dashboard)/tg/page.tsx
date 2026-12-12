"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/tg/page.tsx
 */
/**
 * TG dashboard (tabbed single page).
 * Shows assigned sections only, Present today, Student attendance tab
 * with filters/export, and report/export.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarCheck,
  CalendarDays,
  Download,
  GraduationCap,
  Plus,
  Search,
  UserCog,
  Users,
} from "lucide-react";
import * as XLSX from "xlsx";

import { AttendanceTrendChart } from "@/components/charts/attendance-trend";
import { AttendanceBadge, StatusBadge } from "@/components/dashboard/badges";
import { BulkAccountBar, type BulkAccountAction } from "@/components/dashboard/bulk-account-bar";
import { BulkParentDialog } from "@/components/dashboard/bulk-parent-dialog";
import { EditParentDialog } from "@/components/dashboard/edit-parent-dialog";
import { EditStudentDialog } from "@/components/dashboard/edit-student-dialog";
import { EmptyState } from "@/components/dashboard/empty-state";
import { LowAttendanceList } from "@/components/dashboard/low-attendance-list";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { ResetPasswordDialog } from "@/components/ui/reset-password-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/api-client";
import { cleanSectionLabel, formatISODate, todayISO } from "@/lib/utils";
import { semesterOfDoc } from "@/lib/semester";
import { lastNDates, studentRows } from "@/lib/hooks/analytics";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateCrDialog, CreateStudentDialog } from "@/components/dashboard/create-student-dialog";
import { useTgData } from "@/lib/hooks/use-tg";
import { percentage } from "@/lib/hooks/mappers";

import { useAuth } from "@/lib/auth-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import type { Student, UserProfile } from "@/lib/types";


// Helper function `TgPage`.
export default function TgPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const router = useRouter();
  const { user } = useAuth();
  const { settings } = usePlatformSettings();
  const { sections, branchCode, classes, students, users, attendance, loading, error } = useTgData(user);

  // A TG supervises specific sections, which may span different semesters.
  // Using the branch-wide max semester here hid all attendance whenever an
  // unrelated higher-semester class existed (e.g. Sem 8). Show every session
  // belonging to the assigned sections instead.
  const assignedClassIds = React.useMemo(
    () => new Set(sections.map((section) => section.classId)),
    [sections],
  );
  // Semester comes only from classes the TG is assigned to (not branch-wide).
  const currentSemester = classes
    .filter((item) => assignedClassIds.has(item.id))
    .reduce((max, item) => Math.max(max, item.semester), 1);
  const visibleAttendance = React.useMemo(() => attendance, [attendance]);

  // CR cards shown in the "CR accounts" tab.
  const crs = React.useMemo(() => users.filter((entry) => entry.role === "cr"), [users]);
  // Semester is derived from assigned classes only (branch-wide
  // semester previously hid assigned-section attendance).
  const assignedSemesters = React.useMemo(
    () =>
      [
        ...new Set(
          sections
            .map((section) => classes.find((item) => item.id === section.classId)?.semester)
            .filter((value): value is number => Boolean(value)),
        ),
      ].sort((a, b) => a - b),
    [sections, classes],
  );

  const sectionWithBranch = (name?: string | null) => {
    const label = name ? cleanSectionLabel(name) : "";
    if (!branchCode) return label;
    if (!label || label === "—") return branchCode;
    return `${branchCode}-${label}`;
  };

  const average = React.useMemo(() => {
    const marked = visibleAttendance.reduce(
      (sum, doc) => sum + doc.summary.present + doc.summary.late + doc.summary.absent,
      0,
    );
    const present = visibleAttendance.reduce(
      (sum, doc) => sum + doc.summary.present + doc.summary.late,
      0,
    );
    if (!marked) return 0;
    return Math.round((present / marked) * 100);
  }, [visibleAttendance]);

  const trend = React.useMemo(() => {
    // DAY-WISE (not monthly): one bucket per day, last 14 days
    const buckets: Array<{ month: string; attendance: number; target: number }> = [];
    for (const key of lastNDates(14)) {
      const inDay = visibleAttendance.filter((doc) => doc.date === key);
      const marked = inDay.reduce((sum, doc) => sum + doc.summary.present + doc.summary.late + doc.summary.absent, 0);
      const present = inDay.reduce((sum, doc) => sum + doc.summary.present + doc.summary.late, 0);
      buckets.push({ month: formatISODate(key), attendance: marked ? Math.round((present / marked) * 100) : 0, target: 85 });
    }
    return buckets;
  }, [visibleAttendance]);

  const [attendanceFilter, setAttendanceFilter] = React.useState<"all" | "critical" | "alert">("all");
  const perStudentRows = studentRows(students, visibleAttendance);

  const today = todayISO();
  const todayPresent = React.useMemo(() => {
    const ids = new Set<string>();
    for (const doc of visibleAttendance) {
      if (doc.date !== today) continue;
      for (const [studentId, status] of Object.entries(doc.records ?? {})) {
        if (status === "present" || status === "late") ids.add(studentId);
      }
    }
    return students.filter((student) => ids.has(student.id)).length;
  }, [visibleAttendance, students, today]);

  const studentAttendanceRows = React.useMemo(() => {
    if (attendanceFilter === "critical") return perStudentRows.filter((row) => row.percent < settings.attendanceMinimum);
    if (attendanceFilter === "alert") return perStudentRows.filter((row) => row.percent < settings.attendanceAlert);
    return perStudentRows;
  }, [perStudentRows, attendanceFilter]);

  const [reportSectionId, setReportSectionId] = React.useState("all");
  const [reportFrom, setReportFrom] = React.useState("");
  const [reportTo, setReportTo] = React.useState("");

  const filteredAttendance = React.useMemo(
    () =>
      visibleAttendance.filter(
        (doc) =>
          (reportSectionId === "all" || doc.sectionId === reportSectionId) &&
          (!reportFrom || doc.date >= reportFrom) &&
          (!reportTo || doc.date <= reportTo),
      ),
    [visibleAttendance, reportSectionId, reportFrom, reportTo],
  );
  const filteredStudents = React.useMemo(
    () =>
      reportSectionId === "all"
        ? students
        : students.filter((student) => student.sectionId === reportSectionId),
    [students, reportSectionId],
  );
  const hasReportFilter =
    reportSectionId !== "all" || Boolean(reportFrom) || Boolean(reportTo);

  const downloadExcel = () => {
    const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? id;
    let totalPresent = 0;
    let totalAbsent = 0;
    for (const doc of filteredAttendance) {
      totalPresent += doc.summary.present + doc.summary.late;
      totalAbsent += doc.summary.absent;
    }
    const totalMarked = totalPresent + totalAbsent;
    const overallPercent = totalMarked
      ? Math.round((totalPresent / totalMarked) * 100)
      : 0;

    const overallRow = [{
      Semester: currentSemester,
      "Date range": reportFrom || reportTo
        ? `${reportFrom ? formatISODate(reportFrom) : "start"} → ${reportTo ? formatISODate(reportTo) : "today"}`
        : "All dates",
      Sections: reportSectionId === "all" ? sections.length : 1,
      Students: filteredStudents.length,
      Sessions: filteredAttendance.length,
      Present: totalPresent,
      Absent: totalAbsent,
      "Marked days": totalMarked,
      "Overall attendance (%)": overallPercent,
      "Minimum (%)": settings.attendanceMinimum,
      "Alert (%)": settings.attendanceAlert,
    }];

    const sectionRows = sections
      .filter((section) => reportSectionId === "all" || section.id === reportSectionId)
      .map((section) => {
        const docs = filteredAttendance.filter((doc) => doc.sectionId === section.id);
        const present = docs.reduce((sum, doc) => sum + doc.summary.present + doc.summary.late, 0);
        const absent = docs.reduce((sum, doc) => sum + doc.summary.absent, 0);
        const marked = present + absent;
        return {
          Section: section.name,
          Students: students.filter((student) => student.sectionId === section.id).length,
          Sessions: docs.length,
          Present: present,
          Absent: absent,
          "Marked days": marked,
          "Attendance (%)": marked ? Math.round((present / marked) * 100) : 0,
        };
      });

    const byDate = new Map<string, { present: number; absent: number; sessions: number }>();
    for (const doc of filteredAttendance) {
      const entry = byDate.get(doc.date) ?? { present: 0, absent: 0, sessions: 0 };
      entry.present += doc.summary.present + doc.summary.late;
      entry.absent += doc.summary.absent;
      entry.sessions += 1;
      byDate.set(doc.date, entry);
    }
    const dateRows = [...byDate.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, entry]) => {
        const marked = entry.present + entry.absent;
        return {
          Date: formatISODate(date),
          Semester: currentSemester,
          Sessions: entry.sessions,
          Present: entry.present,
          Absent: entry.absent,
          "Marked days": marked,
          "Attendance (%)": marked ? Math.round((entry.present / marked) * 100) : 0,
        };
      });

    const sessionRows = [...filteredAttendance].sort((a, b) => b.date.localeCompare(a.date)).map((doc) => {
      const marked = doc.summary.present + doc.summary.late + doc.summary.absent;
      return {
        Date: formatISODate(doc.date),
        Section: sectionName(doc.sectionId),
        Semester: semesterOfDoc(doc, sections, classes),
        Period: doc.periodName ?? "Full day",
        Present: doc.summary.present + doc.summary.late,
        Absent: doc.summary.absent,
        Total: marked,
        "Attendance (%)": marked ? Math.round(((doc.summary.present + doc.summary.late) / marked) * 100) : 0,
        "Updated by": doc.updatedByName,
      };
    });
    const studentExport = studentRows(filteredStudents, filteredAttendance).map((row) => ({
      "Roll number": row.student.rollNumber,
      Name: row.student.name,
      Batch: row.student.batch ?? "",
      Section: sectionName(row.student.sectionId),
      Present: row.present + row.late,
      Absent: row.absent,
      "Total marked days": row.marked,
      "Present percentage (%)": row.percent,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(overallRow), "Overall");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sectionRows), "Section summary");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dateRows), "Date-wise");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sessionRows), "Sessions");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(studentExport), "Per-student");
    const suffix = [
      reportSectionId === "all" ? "" : sectionName(reportSectionId),
      reportFrom ? formatISODate(reportFrom).replace(/\//g, "-") : "",
      reportTo ? formatISODate(reportTo).replace(/\//g, "-") : "",
    ].filter(Boolean).join("_");
    XLSX.writeFile(
      wb,
      `tg-report-Sem${currentSemester}${suffix ? `_${suffix}` : ""}-${new Date().toISOString().slice(0, 10)}.xlsx`.replace(/[^\w.-]+/g, "_"),
    );
    toast.success("Report downloaded");
  };

  const downloadStudentAttendanceExcel = () => {
    const rows = studentAttendanceRows.map((row) => ({
      "Roll number": row.student.rollNumber,
      Name: row.student.name,
      Batch: row.student.batch ?? "",
      Section: sections.find((section) => section.id === row.student.sectionId)?.name ?? row.student.sectionId,
      Present: row.present + row.late,
      Absent: row.absent,
      "Total marked": row.marked,
      "Attendance (%)": row.percent,
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), "Student attendance");
    const filterSuffix =
      attendanceFilter === "critical" ? "_Below60" : attendanceFilter === "alert" ? "_Below75" : "";
    XLSX.writeFile(
      workbook,
      `tg-student-attendance_Sem${currentSemester}${filterSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    toast.success(`Exported ${rows.length} student rows`);
  };

  
const [crOpen, setCrOpen] = React.useState(false);
  const [studentOpen, setStudentOpen] = React.useState(false);
  const [bulkParentOpen, setBulkParentOpen] = React.useState(false);
  const [selectedCrs, setSelectedCrs] = React.useState<string[]>([]);
  const [editingStudent, setEditingStudent] = React.useState<Student | null>(null);
  const [editingParent, setEditingParent] = React.useState<UserProfile | null>(null);
  const [parentSearch, setParentSearch] = React.useState("");
  const [resetTarget, setResetTarget] = React.useState<UserProfile | null>(null);
  const [pendingConfirm, setPendingConfirm] = React.useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    action: () => Promise<void>;
  } | null>(null);

  const parentRows = React.useMemo(() => {
    const query = parentSearch.trim().toLowerCase();
    return users
      .filter((account) => account.role === "parent")
      .filter((parent) => {
        if (!query) return true;
        const child = students.find((student) => student.id === parent.linkedStudentId);
        return [
          child?.name,
          child?.rollNumber,
          parent.linkedStudentName,
          parent.name,
          parent.username,
        ].some((value) => String(value ?? "").toLowerCase().includes(query));
      });
  }, [users, students, parentSearch]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading guardian" description="Fetching assigned sections…" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (error) {
    return <EmptyState icon={CalendarCheck} title="Could not load TG data" description={error} />;
  }

  const heading =
    tab === "overview"
      ? "Your assigned classes"
      : tab === "classes"
        ? "My classes"
        : tab === "crs"
          ? "CR accounts"
        : tab === "students"
          ? "Students"
          : tab === "parents"
            ? "Parents"
            : tab === "student-attendance"
            ? "Student attendance"
            : tab === "attendance"
              ? "Report and export"
              : "Overview";

  const updateCrStatus = async (uid: string, status: "active" | "inactive") => {
    try {
      await apiFetch("/api/accounts", { method: "PATCH", body: JSON.stringify({ uid, status }) });
      toast.success(status === "inactive" ? "CR deactivated" : "CR activated");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not update CR."); }
  };
  const bulkCrAction = async (action: BulkAccountAction, password?: string) => {
    const run = async () => {
      try {
        const result = await apiFetch<{
          succeeded: string[];
          failed: Array<{ uid: string; error: string }>;
        }>("/api/accounts/bulk", {
          method: "POST",
          body: JSON.stringify({ uids: selectedCrs, action, password }),
        });
        if (result.failed.length) {
          toast.error(`${result.failed.length} failed: ${result.failed[0].error}`);
        } else {
          toast.success(`${result.succeeded.length} CR${result.succeeded.length === 1 ? "" : "s"} updated`);
        }
        setSelectedCrs([]);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not update CRs.");
        throw error;
      }
    };

    if (action === "delete") {
      setPendingConfirm({
        title: `Delete ${selectedCrs.length} CRs?`,
        description: "These class representatives will lose access. This cannot be undone.",
        action: run,
      });
      return;
    }
    await run();
  };

  const deleteCr = (cr: UserProfile) =>
    setPendingConfirm({
      title: `Delete ${cr.name}?`,
      description: "This CR login will be removed. This cannot be undone.",
      action: async () => {
        try {
          await apiFetch("/api/accounts", {
            method: "DELETE",
            body: JSON.stringify({ uid: cr.uid }),
          });
          toast.success("CR deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete CR.");
          throw error;
        }
      },
    });

  const deleteParent = (parent: UserProfile) =>
    setPendingConfirm({
      title: `Delete ${parent.name}?`,
      description: "This parent login will be removed. This cannot be undone.",
      action: async () => {
        try {
          await apiFetch("/api/accounts", {
            method: "DELETE",
            body: JSON.stringify({ uid: parent.uid }),
          });
          toast.success("Parent deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete parent.");
          throw error;
        }
      },
    });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Teacher Guardian"
        title={heading}
        description={
          tab === "overview"
            ? "Real-time view of the classes and students you are assigned to supervise."
            : tab === "attendance"
              ? "Filter marked sessions by section and date, then download the report as Excel."
              : undefined
        }
        actions={
          <div className="flex items-center gap-2">
            
            {tab === "students" ? (
              <Button onClick={() => setStudentOpen(true)}>
                <Plus className="size-4" />
                Add student
              </Button>
            ) : null}
          </div>
        }
      />

      {tab === "overview" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
            <StatCard label="Assigned sections" value={sections.length} icon={GraduationCap} tone="sky" />
            <StatCard label="Students" value={students.length} icon={Users} />
            <StatCard label="CRs" value={crs.length} icon={UserCog} tone="violet" />
            <StatCard label="Present today" value={`${todayPresent}/${students.length}`} icon={CalendarCheck} tone={todayPresent ? "success" : "warning"} hint={formatISODate(today)} />
            <StatCard label="Semester" value={assignedSemesters.length ? `Sem ${assignedSemesters.join(", ")}` : "—"} icon={CalendarDays} tone="sky" hint="assigned sections" />
            <StatCard
              label="Average attendance"
              value={average ? `${average}%` : "—"}
              icon={CalendarCheck}
              tone={average >= 85 ? "success" : average >= 75 ? "warning" : "danger"}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Attendance trend</CardTitle>
              <CardDescription>Average attendance across assigned sections.</CardDescription>
            </CardHeader>
            <CardContent>
              <AttendanceTrendChart data={trend} />
            </CardContent>
          </Card>

          <LowAttendanceList
            students={students}
            attendance={visibleAttendance}
            sections={sections}
          />
        </>
      ) : null}

      {tab === "classes" ? (
        <Card>
          <CardHeader>
            <CardTitle>My classes</CardTitle>
            <CardDescription>Sections assigned to you.</CardDescription>
          </CardHeader>
          <CardContent>
            {sections.length === 0 ? (
              <EmptyState icon={GraduationCap} title="No classes assigned" description="Your HOD will assign sections to you." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {sections.map((section) => (
                  <div key={section.id} className="rounded-lg border p-3">
                    <p className="text-sm font-medium">{sectionWithBranch(section.name)}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{section.studentCount} students · {section.crUids.length} CRs</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "crs" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>CR accounts</CardTitle>
              <CardDescription>Class representatives of your assigned sections.</CardDescription>
            </div>
            <Button size="sm" onClick={() => setCrOpen(true)}>
              <Plus className="size-3.5" />
              Create CR
            </Button>
          </CardHeader>
          <CardContent>
            <BulkAccountBar
              count={selectedCrs.length}
              onAction={bulkCrAction}
              onClear={() => setSelectedCrs([])}
              includeReset
            />
            {crs.length === 0 ? (
              <EmptyState icon={UserCog} title="No CRs yet" description="Create a CR for one of your assigned sections." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {crs.map((cr) => (
                  <div key={cr.uid} className="rounded-lg border p-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        aria-label={`Select ${cr.name}`}
                        checked={selectedCrs.includes(cr.uid)}
                        onChange={() =>
                          setSelectedCrs((current) =>
                            current.includes(cr.uid)
                              ? current.filter((uid) => uid !== cr.uid)
                              : [...current, cr.uid],
                          )
                        }
                      />
                      <p className="flex-1 text-sm font-medium">{cr.name}</p>
                      <StatusBadge status={cr.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{cr.username}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {cr.sectionName || cr.branchName
                        ? sectionWithBranch(cr.sectionName ?? cr.branchName)
                        : "Assigned section"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => updateCrStatus(cr.uid, cr.status === "inactive" ? "active" : "inactive")}>
                        {cr.status === "inactive" ? "Activate" : "Deactivate"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setResetTarget(cr)}>Reset password</Button>
                      <Button variant="outline" size="sm" onClick={() => deleteCr(cr)}>Delete</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "students" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Students</CardTitle>
              <CardDescription>Students in your assigned sections.</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setBulkParentOpen(true)}>
                <Users className="size-3.5" />
                Bulk parents
              </Button>
              <Button size="sm" onClick={() => setStudentOpen(true)}>
                <Plus className="size-3.5" />
                Add student
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {students.length === 0 ? (
              <EmptyState icon={Users} title="No students yet" description="Add a student to one of your assigned sections." />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Roll number</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Batch</TableHead>
                    <TableHead>Section</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => {
                    return (
                    <TableRow key={student.id}>
                      <TableCell className="font-medium">{student.rollNumber}</TableCell>
                      <TableCell>{student.name}</TableCell>
                      <TableCell>{student.batch ?? "—"}</TableCell>
                      <TableCell>{sectionWithBranch(sections.find((section) => section.id === student.sectionId)?.name ?? student.sectionId)}</TableCell>
                      <TableCell><Button variant="outline" size="sm" onClick={() => setEditingStudent(student)}>Edit</Button></TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
                </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "parents" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Parents</CardTitle>
              <CardDescription>Parent accounts linked to students in your assigned sections.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full max-w-xs">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-9 pl-9"
                  placeholder="Search student, roll, parent or mobile…"
                  value={parentSearch}
                  onChange={(event) => setParentSearch(event.target.value)}
                />
              </div>
              <Button variant="outline" size="sm" onClick={() => setBulkParentOpen(true)}>
                <Users className="size-3.5" />
                Bulk add parents
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {parentRows.length === 0 ? (
              <EmptyState
                icon={Users}
                title={parentSearch ? "No matching parents" : "No parents yet"}
                description={parentSearch ? "Try a different student name, roll number, parent name or mobile." : "Use Bulk add parents to create parent accounts from roll numbers."}
              />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student name</TableHead>
                      <TableHead>Roll number</TableHead>
                      <TableHead>Parent name</TableHead>
                      <TableHead>Mobile number</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parentRows.map((parent) => {
                        const child = students.find((student) => student.id === parent.linkedStudentId);
                        return (
                          <TableRow key={parent.uid}>
                            <TableCell className="font-medium">{child?.name ?? parent.linkedStudentName ?? "—"}</TableCell>
                            <TableCell>{child?.rollNumber ?? "—"}</TableCell>
                            <TableCell>{parent.name}</TableCell>
                            <TableCell className="font-mono text-xs">{parent.username}</TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-2">
                                <Button variant="outline" size="sm" onClick={() => setEditingParent(parent)}>Edit</Button>
                                <Button variant="destructive" size="sm" onClick={() => deleteParent(parent)}>Delete</Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "student-attendance" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Student attendance</CardTitle>
              <CardDescription>
                Present, absent and marked days for every student in your assigned sections.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={attendanceFilter}
                onValueChange={(value) => setAttendanceFilter(value as "all" | "critical" | "alert")}
              >
                <SelectTrigger className="h-9 w-52">
                  <SelectValue placeholder="All students" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All students</SelectItem>
                  <SelectItem value="critical">Below {settings.attendanceMinimum}%</SelectItem>
                  <SelectItem value="alert">Below {settings.attendanceAlert}%</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={downloadStudentAttendanceExcel}>
                <Download className="size-4" />
                Export Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-xs text-muted-foreground">
              {studentAttendanceRows.length} of {students.length} students
              {attendanceFilter === "critical"
                ? ` below ${settings.attendanceMinimum}%`
                : attendanceFilter === "alert"
                  ? ` below ${settings.attendanceAlert}%`
                  : ""}
            </p>
            {studentAttendanceRows.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No students match this filter"
                description="Try another filter or add students to your sections."
              />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Roll number</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Batch</TableHead>
                      <TableHead>Section</TableHead>
                      <TableHead>Present</TableHead>
                      <TableHead>Absent</TableHead>
                      <TableHead>Total marked</TableHead>
                      <TableHead>Attendance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {studentAttendanceRows.map((row) => (
                      <TableRow key={row.student.id}>
                        <TableCell className="font-medium">{row.student.rollNumber}</TableCell>
                        <TableCell>{row.student.name}</TableCell>
                        <TableCell>{row.student.batch ?? "—"}</TableCell>
                        <TableCell>{sectionWithBranch(sections.find((section) => section.id === row.student.sectionId)?.name ?? row.student.sectionId)}</TableCell>
                        <TableCell>{row.present + row.late}</TableCell>
                        <TableCell>{row.absent}</TableCell>
                        <TableCell>{row.marked}</TableCell>
                        <TableCell><AttendanceBadge value={row.percent} showLabel /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "attendance" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Report and export</CardTitle>
              <CardDescription>Live records from your assigned sections. Filter, review, then export.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={downloadExcel} disabled={!filteredAttendance.length}>
              <Download className="size-4" /> Download Excel
            </Button>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border bg-muted/40 p-3">
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Section</p>
                <Select value={reportSectionId} onValueChange={setReportSectionId}>
                  <SelectTrigger className="h-9 w-48"><SelectValue placeholder="All sections" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All sections</SelectItem>
                    {sections.map((section) => (
                      <SelectItem key={section.id} value={section.id}>{section.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">From</p>
                <Input
                  type="date"
                  className="h-9 w-40"
                  value={reportFrom}
                  max={reportTo || undefined}
                  onChange={(event) => setReportFrom(event.target.value)}
                />
                <p className="text-[10px] text-muted-foreground">
                  {reportFrom ? formatISODate(reportFrom) : "Pick a date"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">To</p>
                <Input
                  type="date"
                  className="h-9 w-40"
                  value={reportTo}
                  min={reportFrom || undefined}
                  onChange={(event) => setReportTo(event.target.value)}
                />
                <p className="text-[10px] text-muted-foreground">
                  {reportTo ? formatISODate(reportTo) : "Pick a date"}
                </p>
              </div>
              {hasReportFilter ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setReportSectionId("all");
                    setReportFrom("");
                    setReportTo("");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
              <span className="ml-auto self-center text-xs text-muted-foreground">
                {filteredAttendance.length} of {visibleAttendance.length} sessions
              </span>
            </div>

            {visibleAttendance.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No attendance yet" description="Marked by the CRs of your assigned sections." />
            ) : filteredAttendance.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No sessions match these filters" description="Try a different section or date range." />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Semester</TableHead>
                    <TableHead>Section</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Attendance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAttendance.slice(0, 50).map((doc) => (
                    <TableRow key={doc.id} className="cursor-pointer hover:bg-accent" onClick={() => router.push(`/tg/attendance/${encodeURIComponent(doc.id)}`)}>
                      <TableCell>{formatISODate(doc.date)}</TableCell>
                      <TableCell>Sem {semesterOfDoc(doc, sections, classes)}</TableCell>
                      <TableCell>{sections.find((section) => section.id === doc.sectionId)?.name ?? doc.sectionId}{doc.periodName ? ` · ${doc.periodName}` : ""}</TableCell>
                      <TableCell>{doc.summary.present + doc.summary.late}</TableCell>
                      <TableCell>{doc.summary.absent}</TableCell>
                      <TableCell><AttendanceBadge value={percentage(doc.summary)} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
                </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <CreateCrDialog open={crOpen} onOpenChange={setCrOpen} sections={sections} />
      <CreateStudentDialog open={studentOpen} onOpenChange={setStudentOpen} sections={sections} />
      <BulkParentDialog open={bulkParentOpen} onOpenChange={setBulkParentOpen} />
      {editingStudent ? (
        <EditStudentDialog
          key={editingStudent.id}
          student={editingStudent}
          onOpenChange={(open) => (open ? undefined : setEditingStudent(null))}
        />
      ) : null}
      {editingParent ? (
        <EditParentDialog
          key={editingParent.uid}
          parent={editingParent}
          student={students.find((student) => student.id === editingParent.linkedStudentId)}
          onOpenChange={(open) => (open ? undefined : setEditingParent(null))}
        />
      ) : null}
      {resetTarget ? (
        <ResetPasswordDialog
          key={resetTarget.uid}
          open
          onOpenChange={(open) => (open ? undefined : setResetTarget(null))}
          targetName={resetTarget.name}
          onSubmit={async (password) => {
            try {
              await apiFetch("/api/accounts", {
                method: "PATCH",
                body: JSON.stringify({ uid: resetTarget.uid, password }),
              });
              toast.success("CR password reset");
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not reset password.");
              throw error;
            }
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        onOpenChange={(open) => (open ? undefined : setPendingConfirm(null))}
        title={pendingConfirm?.title ?? ""}
        description={pendingConfirm?.description ?? ""}
        confirmLabel={pendingConfirm?.confirmLabel}
        onConfirm={() => pendingConfirm?.action() ?? Promise.resolve()}
      />
    </div>
  );
}
