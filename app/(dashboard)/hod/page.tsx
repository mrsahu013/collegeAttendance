"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/hod/page.tsx
 */
/**
 * HOD dashboard (tabbed single page).
 * Tabs: overview, teachers, students, classes, student-attendance,
 *       reports, archive.
 * The semester toggle scopes the whole page via scoped* values.
 * Archive tab supports overall totals, Excel export and server delete.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  GraduationCap,
  History,
  Loader2,
  Plus,
  Search,
  Upload,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { AttendanceTrendChart } from "@/components/charts/attendance-trend";
import { AttendanceBadge, StatusBadge } from "@/components/dashboard/badges";
import { BulkAccountBar, type BulkAccountAction } from "@/components/dashboard/bulk-account-bar";
import { BulkParentDialog } from "@/components/dashboard/bulk-parent-dialog";
import { EditParentDialog } from "@/components/dashboard/edit-parent-dialog";
import { EditStudentDialog } from "@/components/dashboard/edit-student-dialog";
import { EditUsernameDialog } from "@/components/dashboard/edit-username-dialog";
import { AutoUsernameField } from "@/components/dashboard/auto-username-field";
import { EmptyState } from "@/components/dashboard/empty-state";
import { LowAttendanceList } from "@/components/dashboard/low-attendance-list";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResetPasswordDialog } from "@/components/ui/reset-password-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiFetch, apiFetchBlob } from "@/lib/api-client";
import { batchContextLabel, formatISODate, todayISO } from "@/lib/utils";
import { semesterOfDoc } from "@/lib/semester";
import { useHodData, useWeeklyReports } from "@/lib/hooks/use-hod";
import { percentage } from "@/lib/hooks/mappers";
import { lastNDates, studentRows } from "@/lib/hooks/analytics";

import * as XLSX from "xlsx";
import { useAuth } from "@/lib/auth-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import type { ClassRoom, Section, Student, UserProfile, WeeklyReport } from "@/lib/types";
import { BulkAddStudentsDialog, classLabel, sectionLabel } from "@/components/hod/bulk-add-students";

type ArchiveDoc = {
  id: string;
  sectionId?: string;
  date?: string;
  semester?: number;
  batch?: string;
  label?: string;
  periodName?: string;
  records?: Record<string, string>;
  summary?: { present: number; absent: number; late: number; unmarked: number; total: number };
  updatedByName?: string;
  archivedSemester?: number;
  archivedAt?: { seconds?: number } | string;
};

type ArchiveOverall = {
  key: string;
  batch: string;
  semester: number;
  sectionId: string;
  sectionName: string;
  label: string;
  sessions: number;
  students: number;
  present: number;
  late: number;
  absent: number;
  marked: number;
  percent: number;
  archivedAt: ArchiveDoc["archivedAt"];
};

// Helper function `archiveTime`.
function archiveTime(value: ArchiveDoc["archivedAt"]) {
  if (!value) return "—";
  if (typeof value === "string") return value.slice(0, 16).replace("T", " ");
  if (value.seconds) return new Date(value.seconds * 1000).toLocaleString("en-IN");
  return "—";
}

// Helper function `HodPage`.
export default function HodPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const router = useRouter();
  const { user } = useAuth();
  const { settings } = usePlatformSettings();
  const {
    branch,
    users,
    sections,
    classes,
    students,
    attendance,
    loading,
    error,
  } = useHodData(user);
  const weeklyReports = useWeeklyReports(user?.branchId ?? null);
  const branchCode = branch?.code ?? "";

  const [sectionOpen, setSectionOpen] = React.useState(false);
  const [studentOpen, setStudentOpen] = React.useState(false);
  const [bulkParentOpen, setBulkParentOpen] = React.useState(false);
  const [editingParent, setEditingParent] = React.useState<UserProfile | null>(null);
  const [parentSearch, setParentSearch] = React.useState("");
  const [tgOpen, setTgOpen] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [selectedTgs, setSelectedTgs] = React.useState<string[]>([]);
  const [reportSectionId, setReportSectionId] = React.useState("all");
  const [reportFrom, setReportFrom] = React.useState("");
  const [reportTo, setReportTo] = React.useState("");
  const [studentSearch, setStudentSearch] = React.useState("");
  const [attendanceFilter, setAttendanceFilter] = React.useState<"all" | "critical" | "alert">("all");
  const [archiveDocs, setArchiveDocs] = React.useState<ArchiveDoc[]>([]);
  const [archiveLoading, setArchiveLoading] = React.useState(false);
  const [archiveError, setArchiveError] = React.useState("");
  const [archiveSemester, setArchiveSemester] = React.useState<number | "all">("all");
  const [archiveDetail, setArchiveDetail] = React.useState<ArchiveOverall | null>(null);
  const [archiveDeleteTarget, setArchiveDeleteTarget] = React.useState<ArchiveOverall | null>(null);
  const [expandedSections, setExpandedSections] = React.useState<Record<string, boolean>>({});
  const [hodSemester, setHodSemester] = React.useState<number | "all">("all");
  const [editingStudent, setEditingStudent] = React.useState<Student | null>(null);
  const [editingUsername, setEditingUsername] = React.useState<UserProfile | null>(null);
  const [editingClass, setEditingClass] = React.useState<ClassRoom | null>(null);
  const [resetTarget, setResetTarget] = React.useState<UserProfile | null>(null);
  const [pendingConfirm, setPendingConfirm] = React.useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    tone?: "danger" | "primary";
    action: () => Promise<void>;
  } | null>(null);

  const loadArchive = React.useCallback(async () => {
    setArchiveLoading(true);
    setArchiveError("");
    try {
      const result = await apiFetch<{ docs: ArchiveDoc[] }>("/api/attendance/archive");
      setArchiveDocs(result.docs ?? []);
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : "Could not load archive.");
      setArchiveDocs([]);
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (tab === "archive") void loadArchive();
  }, [tab, loadArchive]);

  // Server-side delete: HOD is branch-scoped by the API, not just the UI.
  const deleteArchiveGroup = async (row: ArchiveOverall) => {
    try {
      const result = await apiFetch<{ deleted: number }>("/api/attendance/archive", {
        method: "DELETE",
        body: JSON.stringify({ semester: row.semester, sectionId: row.sectionId }),
      });
      toast.success(`${result.deleted} archived session${result.deleted === 1 ? "" : "s"} deleted from server`);
      setArchiveDetail((current) => (current?.key === row.key ? null : current));
      await loadArchive();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete archive data.");
      throw error;
    }
  };

    // scoped* values below narrow every section/class/student/teacher
  // to the selected semester, so the toggle affects the WHOLE page.
  const sortedSections = React.useMemo(() => {
    const sem = (classId: string) => {
      const cls = classes.find((c) => c.id === classId);
      return cls ? cls.semester : 99;
    };
    return [...sections].sort((a, b) => {
      const sd = sem(a.classId) - sem(b.classId);
      if (sd !== 0) return sd;
      return a.name.localeCompare(b.name);
    });
  }, [sections, classes]);

  const sortedClasses = React.useMemo(
    () => [...classes].sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name)),
    [classes],
  );

  const semesterOptions = React.useMemo(
    () => [...new Set(classes.map((item) => item.semester))].sort((a, b) => b - a),
    [classes],
  );
  const currentSemester = semesterOptions[0] ?? 1;
  const batchOptions = React.useMemo(
    () =>
      [
        ...new Set(
          [...sections.map((section) => section.batch), ...students.map((student) => student.batch)]
            .filter((batch): batch is string => Boolean(batch))
            .map((batch) => String(batch).trim())
            .filter(Boolean),
        ),
      ].sort(),
    [sections, students],
  );

  const visibleAttendance = React.useMemo(
    () =>
      hodSemester === "all"
        ? attendance
        : attendance.filter(
            (doc) => semesterOfDoc(doc, sections, classes) === hodSemester,
          ),
    [attendance, hodSemester, sections, classes],
  );

  // A single effective scope for the whole page: the header semester controls
  // classes, sections, students, teachers and attendance — not just the report.
  const semesterOfSection = React.useCallback(
    (sectionId: string) => {
      const section = sections.find((item) => item.id === sectionId);
      return classes.find((item) => item.id === section?.classId)?.semester ?? 1;
    },
    [sections, classes],
  );
  // Semester filter for the WHOLE page: every list below uses scoped* values.
  const scopedSections = React.useMemo(
    () =>
      hodSemester === "all"
        ? sections
        : sections.filter((section) => semesterOfSection(section.id) === hodSemester),
    [sections, hodSemester, semesterOfSection],
  );
  const scopedClasses = React.useMemo(
    () => (hodSemester === "all" ? classes : classes.filter((item) => item.semester === hodSemester)),
    [classes, hodSemester],
  );
  // Students belong to a section; scope them via that section's class semester.
  const scopedStudents = React.useMemo(
    () =>
      hodSemester === "all"
        ? students
        : students.filter((student) => semesterOfSection(student.sectionId) === hodSemester),
    [students, hodSemester, semesterOfSection],
  );
  // sorted* values are display-ordered; visible* intersect them with scope.
  const visibleSections = React.useMemo(
    () => sortedSections.filter((section) => scopedSections.some((item) => item.id === section.id)),
    [sortedSections, scopedSections],
  );
  const visibleClasses = React.useMemo(
    () => sortedClasses.filter((item) => scopedClasses.some((cls) => cls.id === item.id)),
    [sortedClasses, scopedClasses],
  );

const branchTgs = React.useMemo(
    () => users.filter((entry) => entry.role === "tg" && entry.branchId === user?.branchId),
    [users, user?.branchId],
  );
  const scopedTgs = React.useMemo(
    () =>
      hodSemester === "all"
        ? branchTgs
        : branchTgs.filter((teacher) =>
            scopedSections.some((section) => (section.tgUids ?? []).includes(teacher.uid)),
          ),
    [branchTgs, scopedSections, hodSemester],
  );

  const today = todayISO();
  const todayPresent = React.useMemo(() => {
    const ids = new Set<string>();
    for (const doc of visibleAttendance) {
      if (doc.date !== today) continue;
      for (const [studentId, status] of Object.entries(doc.records ?? {})) {
        if (status === "present" || status === "late") ids.add(studentId);
      }
    }
    return scopedStudents.filter((student) => ids.has(student.id)).length;
  }, [visibleAttendance, scopedStudents, today]);

  const assignTg = async (sectionId: string, uid: string) => {
    try { await apiFetch("/api/assignments", { method: "POST", body: JSON.stringify({ type: "tg", sectionId, uid, action: "assign" }) }); toast.success("Section assigned"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not assign section."); }
  };
  const unassignTg = async (sectionId: string, uid: string) => {
    try { await apiFetch("/api/assignments", { method: "POST", body: JSON.stringify({ type: "tg", sectionId, uid, action: "unassign" }) }); toast.success("Section unassigned"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not unassign section."); }
  };
  const updateTgStatus = async (uid: string, status: "active" | "inactive") => {
    try { await apiFetch("/api/accounts", { method: "PATCH", body: JSON.stringify({ uid, status }) }); toast.success(status === "inactive" ? "Teacher deactivated" : "Teacher activated"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not update teacher."); }
  };
  const deleteTg = (teacher: UserProfile) =>
    setPendingConfirm({
      title: `Delete ${teacher.name}?`,
      description:
        "The teacher account and the CRs in their assigned sections will be removed. This cannot be undone.",
      action: async () => {
        try {
          await apiFetch("/api/accounts", {
            method: "DELETE",
            body: JSON.stringify({ uid: teacher.uid }),
          });
          toast.success("Teacher deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete teacher.");
          throw error;
        }
      },
    });

  const deleteSection = (section: Section) =>
    setPendingConfirm({
      title: `Delete section ${section.name}?`,
      description:
        "Remove this section's students first. The linked class stays until you delete it separately.",
      action: async () => {
        try {
          await apiFetch("/api/sections", {
            method: "DELETE",
            body: JSON.stringify({ sectionId: section.id }),
          });
          toast.success("Section deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete section.");
          throw error;
        }
      },
    });

  const deleteClass = (classDoc: ClassRoom) =>
    setPendingConfirm({
      title: `Delete ${classLabel(classDoc)}?`,
      description: "Delete this class's sections first. This cannot be undone.",
      action: async () => {
        try {
          await apiFetch("/api/classes", {
            method: "DELETE",
            body: JSON.stringify({ classId: classDoc.id }),
          });
          toast.success("Class deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete class.");
          throw error;
        }
      },
    });

  const bulkTgAction = async (action: BulkAccountAction, password?: string) => {
    const run = async () => {
      try {
        const result = await apiFetch<{
          succeeded: string[];
          failed: Array<{ uid: string; error: string }>;
        }>("/api/accounts/bulk", {
          method: "POST",
          body: JSON.stringify({ uids: selectedTgs, action, password }),
        });
        if (result.failed.length) {
          toast.error(`${result.failed.length} failed: ${result.failed[0].error}`);
        } else {
          toast.success(`${result.succeeded.length} teacher${result.succeeded.length === 1 ? "" : "s"} updated`);
        }
        setSelectedTgs([]);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not update teachers.");
        throw error;
      }
    };

    if (action === "delete") {
      setPendingConfirm({
        title: `Delete ${selectedTgs.length} teachers?`,
        description: "CRs in their assigned sections will also be removed. This cannot be undone.",
        action: run,
      });
      return;
    }
    await run();
  };

  const promoteClass = (classDoc: ClassRoom) =>
    setPendingConfirm({
      title: `Promote ${classLabel(classDoc)}?`,
      description: `Archive this semester's attendance and move the class to Semester ${classDoc.semester + 1}. Sections and students stay the same.`,
      confirmLabel: "Promote",
      tone: "primary",
      action: async () => {
        try {
          const result = await apiFetch<{ semester: number; archived: number }>(
            "/api/classes/promote",
            { method: "POST", body: JSON.stringify({ classId: classDoc.id }) },
          );
          toast.success(
            `Promoted to Sem ${result.semester} · ${result.archived} session${result.archived === 1 ? "" : "s"} archived`,
          );
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not promote class.");
          throw error;
        }
      },
    });

  const deleteStudent = (student: Student) =>
    setPendingConfirm({
      title: `Delete ${student.name}?`,
      description:
        "The student login and record will be removed. Past attendance entries stay in the section history.",
      action: async () => {
        try {
          await apiFetch("/api/students", {
            method: "DELETE",
            body: JSON.stringify({ studentId: student.id }),
          });
          toast.success("Student deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete student.");
          throw error;
        }
      },
    });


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

  const totals = React.useMemo(
    () =>
      visibleAttendance.reduce(
        (acc, doc) => ({
          present: acc.present + doc.summary.present,
          absent: acc.absent + doc.summary.absent,
          late: acc.late + doc.summary.late,
          total: acc.total + doc.summary.total,
        }),
        { present: 0, absent: 0, late: 0, total: 0 },
      ),
    [visibleAttendance],
  );

  const average = React.useMemo(() => {
    const marked = totals.present + totals.late + totals.absent;
    if (!marked) return 0;
    return Math.round(((totals.present + totals.late) / marked) * 100);
  }, [totals]);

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
        ? scopedStudents
        : scopedStudents.filter((student) => student.sectionId === reportSectionId),
    [scopedStudents, reportSectionId],
  );

  const hasReportFilter =
    reportSectionId !== "all" || Boolean(reportFrom) || Boolean(reportTo);

  const studentGroups = React.useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    const matching = scopedStudents.filter((student) => {
      if (!query) return true;
      return [student.name, student.rollNumber]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
    const groups = visibleSections
      .map((section) => ({
        section,
        cls: scopedClasses.find((item) => item.id === section.classId),
        rows: matching.filter((student) => student.sectionId === section.id),
      }))
      .filter((group) => group.rows.length > 0 || !query);
    const unassigned = matching.filter(
      (student) => !scopedSections.some((section) => section.id === student.sectionId),
    );
    return { groups, unassigned, total: matching.length };
  }, [scopedStudents, studentSearch, visibleSections, scopedClasses, scopedSections]);

  const downloadExcel = () => {
    const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? id;
    const attendanceRows = [...filteredAttendance].sort((a, b) => b.date.localeCompare(a.date)).map((doc) => {
      const marked = doc.summary.present + doc.summary.late + doc.summary.absent;
      return {
        Date: formatISODate(doc.date),
        Batch: doc.batch ?? "",
        Section: sectionName(doc.sectionId),
        Semester: semesterOfDoc(doc, sections, classes),
        Present: doc.summary.present + doc.summary.late,
        Absent: doc.summary.absent,
        Total: marked,
        "Percent (%)": marked ? Math.round(((doc.summary.present + doc.summary.late) / marked) * 100) : 0,
        "Updated by": doc.updatedByName,
      };
    });
    const perStudent = studentRows(filteredStudents, filteredAttendance).map((r) => ({
      "Roll number": r.student.rollNumber,
      Name: r.student.name,
      Batch: r.student.batch ?? "",
      Section: sectionName(r.student.sectionId),
      Present: r.present + r.late,
      Absent: r.absent,
      "Total marked days": r.marked,
      "Present percentage (%)": r.percent,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attendanceRows), "Attendance");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(perStudent), "Per-student");
    const suffix = [
      hodSemester === "all" ? "" : `Sem${hodSemester}`,
      reportSectionId === "all" ? "" : sectionName(reportSectionId),
      reportFrom ? formatISODate(reportFrom).replace(/\//g, "-") : "",
      reportTo ? formatISODate(reportTo).replace(/\//g, "-") : "",
    ]
      .filter(Boolean)
      .join("_");
    XLSX.writeFile(
      wb,
      `hod-attendance-${branch?.name ?? "branch"}${suffix ? `_${suffix}` : ""}-${new Date().toISOString().slice(0, 10)}.xlsx`.replace(/[^\w.-]+/g, "_"),
    );
  };

  const downloadWeekly = async (report: WeeklyReport) => {
    try {
      const blob = await apiFetchBlob(`/api/reports/weekly/${encodeURIComponent(report.id)}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `weekly-report-${report.week}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      toast.success("Weekly report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download report.");
    }
  };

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

  // Latest saved session per section -> how many students are present out of the
  // enrolled total, scoped by the semester selected in the page header.
  const sectionStrength = React.useMemo(() => {
    return visibleSections
      .map((section) => {
        const cls = scopedClasses.find((item) => item.id === section.classId);
        const roster = scopedStudents.filter((student) => student.sectionId === section.id);
        const sessions = visibleAttendance
          .filter((doc) => doc.sectionId === section.id)
          .sort((a, b) => b.date.localeCompare(a.date));
        const latest = sessions[0];
        const presentIds = new Set(
          Object.entries(latest?.records ?? {})
            .filter(([, status]) => status === "present" || status === "late")
            .map(([studentId]) => studentId),
        );
        const present = roster.filter((student) => presentIds.has(student.id)).length;
        const todayIds = new Set<string>();
        for (const doc of visibleAttendance) {
          if (doc.sectionId !== section.id || doc.date !== today) continue;
          for (const [studentId, status] of Object.entries(doc.records ?? {})) {
            if (status === "present" || status === "late") todayIds.add(studentId);
          }
        }
        return {
          section,
          cls,
          total: roster.length,
          present,
          todayPresent: roster.filter((student) => todayIds.has(student.id)).length,
          label: batchContextLabel({
            batch: section.batch,
            branchCode,
            branchName: branch?.name,
            semester: cls?.semester,
            sectionName: section.name,
          }),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }, [visibleSections, scopedClasses, scopedStudents, visibleAttendance, branchCode, branch?.name, today]);

  const archiveSemesters = React.useMemo(
    () =>
      [
        ...new Set(
          archiveDocs
            .map((doc) => Number(doc.archivedSemester ?? doc.semester ?? 0))
            .filter((semester) => semester > 0),
        ),
      ].sort((a, b) => b - a),
    [archiveDocs],
  );
  const archiveRows = React.useMemo(
    () =>
      archiveSemester === "all"
        ? archiveDocs
        : archiveDocs.filter(
            (doc) => Number(doc.archivedSemester ?? doc.semester ?? 0) === archiveSemester,
          ),
    [archiveDocs, archiveSemester],
  );

  // One overall row per batch + semester + section instead of one row per date.
  const archiveOverallRows = React.useMemo(() => {
    const groups = new Map<string, ArchiveOverall>();
    for (const doc of archiveRows) {
      const semester = Number(doc.archivedSemester ?? doc.semester ?? 0);
      const sectionId = String(doc.sectionId ?? "");
      const key = `${semester}|${sectionId}`;
      const summary = doc.summary ?? { present: 0, absent: 0, late: 0, unmarked: 0, total: 0 };
      const studentIds = Object.keys(doc.records ?? {});
      const current = groups.get(key) ?? {
        key,
        batch: String(doc.batch ?? ""),
        semester,
        sectionId,
        sectionName: sections.find((section) => section.id === sectionId)?.name ?? sectionId,
        label: doc.label || batchContextLabel({
          batch: doc.batch,
          branchCode,
          branchName: branch?.name,
          semester,
          sectionName: sections.find((section) => section.id === sectionId)?.name ?? sectionId,
        }),
        sessions: 0,
        students: 0,
        present: 0,
        late: 0,
        absent: 0,
        marked: 0,
        percent: 0,
        archivedAt: doc.archivedAt,
      };
      current.sessions += 1;
      current.present += summary.present ?? 0;
      current.late += summary.late ?? 0;
      current.absent += summary.absent ?? 0;
      current.marked += (summary.present ?? 0) + (summary.late ?? 0) + (summary.absent ?? 0);
      current.students = Math.max(current.students, studentIds.length);
      current.archivedAt = doc.archivedAt;
      groups.set(key, current);
    }
    return [...groups.values()]
      .map((row) => ({
        ...row,
        percent: row.marked ? Math.round(((row.present + row.late) / row.marked) * 100) : 0,
      }))
      .sort((a, b) => b.semester - a.semester || a.sectionName.localeCompare(b.sectionName));
  }, [archiveRows, sections, branchCode, branch?.name]);

  // Student-wise totals across every archived session in a group.
  const archiveStudentSummaries = React.useMemo(() => {
    const result = new Map<string, Map<string, { present: number; late: number; absent: number }>>();
    for (const doc of archiveRows) {
      const semester = Number(doc.archivedSemester ?? doc.semester ?? 0);
      const key = `${semester}|${String(doc.sectionId ?? "")}`;
      if (!result.has(key)) result.set(key, new Map());
      const map = result.get(key)!;
      for (const [studentId, status] of Object.entries(doc.records ?? {})) {
        const entry = map.get(studentId) ?? { present: 0, late: 0, absent: 0 };
        if (status === "present") entry.present += 1;
        else if (status === "late") entry.late += 1;
        else if (status === "absent") entry.absent += 1;
        map.set(studentId, entry);
      }
    }
    return result;
  }, [archiveRows]);

  const downloadArchiveExcel = () => {
    const overallRows = archiveOverallRows.map((row) => ({
      Batch: row.batch,
      Branch: branchCode || branch?.name || "",
      Semester: row.semester,
      Section: row.sectionName,
      Sessions: row.sessions,
      Students: row.students,
      Present: row.present + row.late,
      Absent: row.absent,
      "Total marked": row.marked,
      "Attendance (%)": row.percent,
      "Archived at": archiveTime(row.archivedAt),
    }));

    const studentSummaryRows = archiveOverallRows.flatMap((row) => {
      const entries = archiveStudentSummaries.get(row.key) ?? new Map();
      return [...entries.entries()].map(([studentId, counts]) => {
        const marked = counts.present + counts.late + counts.absent;
        return {
          Batch: row.batch,
          Branch: branchCode || branch?.name || "",
          Semester: row.semester,
          Section: row.sectionName,
          "Roll number": students.find((student) => student.id === studentId)?.rollNumber ?? "",
          "Student name": students.find((student) => student.id === studentId)?.name ?? studentId,
          Present: counts.present + counts.late,
          Absent: counts.absent,
          "Total marked": marked,
          "Attendance (%)": marked ? Math.round(((counts.present + counts.late) / marked) * 100) : 0,
        };
      });
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(overallRows), "Overall");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(studentSummaryRows), "Student summary");
    const semesterSuffix = archiveSemester === "all" ? "AllSem" : `Sem${archiveSemester}`;
    XLSX.writeFile(
      workbook,
      `hod-archive_${semesterSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    toast.success(`Exported ${overallRows.length} archived groups`);
  };

  const studentAttendanceRows = React.useMemo(() => {
    const rows = studentRows(scopedStudents, visibleAttendance);
    if (attendanceFilter === "critical") return rows.filter((row) => row.percent < settings.attendanceMinimum);
    if (attendanceFilter === "alert") return rows.filter((row) => row.percent < settings.attendanceAlert);
    return rows;
  }, [scopedStudents, visibleAttendance, attendanceFilter]);

  const downloadStudentAttendanceExcel = () => {
    const rows = studentAttendanceRows.map((row) => ({
      "Roll number": row.student.rollNumber,
      Name: row.student.name,
      Batch: row.student.batch ?? "",
      Section: scopedSections.find((section) => section.id === row.student.sectionId)?.name ?? row.student.sectionId,
      Semester: scopedSections.find((section) => section.id === row.student.sectionId)
        ? scopedClasses.find((item) => item.id === scopedSections.find((section) => section.id === row.student.sectionId)?.classId)?.semester ?? ""
        : "",
      Present: row.present + row.late,
      Absent: row.absent,
      "Total marked": row.marked,
      "Attendance (%)": row.percent,
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(rows),
      "Student attendance",
    );
    const semesterSuffix = hodSemester === "all" ? "AllSem" : `Sem${hodSemester}`;
    const filterSuffix =
      attendanceFilter === "critical" ? "_Below60" : attendanceFilter === "alert" ? "_Below75" : "";
    XLSX.writeFile(
      workbook,
      `hod-student-attendance_${semesterSuffix}${filterSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    toast.success(`Exported ${rows.length} student rows`);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading department" description="Fetching branch records…" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState icon={CalendarCheck} title="Could not load department data" description={error} />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Head of Department"
        title={
          tab === "teachers"
            ? "Teachers & guardians"
            : tab === "classes"
              ? "Classes & sections"
              : tab === "students"
                  ? "Students"
                  : tab === "parents"
                    ? "Parents"
                    : tab === "student-attendance"
                      ? "Student attendance"
                    : tab === "archive"
                      ? "Archive data"
                      : tab === "reports"
                        ? "Reports & analytics"
                        : "Your department"
        }
        description={
          tab === "teachers"
            ? "Department teachers supervise the guardians and representatives."
            : tab === "classes"
              ? "Create classes and sections for your branch."
              : tab === "students"
                  ? "Add, edit and review students under your care."
              : tab === "parents"
                  ? "Parent accounts linked to students in your branch."
                : tab === "student-attendance"
                  ? "Every student's present, absent, marked days and attendance percentage."
                : tab === "archive"
                  ? "Saved sessions from promoted semesters, kept with full details."
                : tab === "reports"
                  ? "Attendance trends and per-section reports for your branch."
                  : "Teacher, section and student overview for your branch."
        }
        actions={
          <>
            <Select
              value={hodSemester === "all" ? "all" : String(hodSemester)}
              onValueChange={(value) =>
                setHodSemester(value === "all" ? "all" : Number(value))
              }
            >
              <SelectTrigger className="h-9 w-40">
                <SelectValue placeholder="Semester" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All semesters</SelectItem>
                {semesterOptions.map((semester) => (
                  <SelectItem key={semester} value={String(semester)}>
                    Semester {semester}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {tab === "classes" ? (
              <>
                <Button variant="outline" onClick={() => setSectionOpen(true)}>
                  <Plus className="size-4" /> Add section
                </Button>
                
              </>
            ) : null}
            {tab === "students" ? (
              <Button onClick={() => setStudentOpen(true)}>
                <Plus className="size-4" /> Add student
              </Button>
            ) : null}
            {tab === "parents" ? (
              <Button variant="outline" onClick={() => setBulkParentOpen(true)}>
                <Users className="size-4" /> Bulk add parents
              </Button>
            ) : null}
            {tab === "teachers" ? (
              <Button onClick={() => setTgOpen(true)}>
                <Plus className="size-4" /> Create TG
              </Button>
            ) : null}
          </>
        }
      />

      {tab === "overview" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Teachers" value={scopedTgs.length} icon={UserCog} tone="violet" hint={hodSemester === "all" ? "in your branch" : `Semester ${hodSemester}`} />
            <StatCard label="Sections" value={scopedSections.length} icon={GraduationCap} tone="sky" hint={`${scopedClasses.length} classes`} />
            <StatCard label="Students" value={scopedStudents.length} icon={Users} hint={hodSemester === "all" ? "in your branch" : `Semester ${hodSemester}`} />
            <StatCard label="Present today" value={`${todayPresent}/${scopedStudents.length}`} icon={CalendarCheck} tone={todayPresent ? "success" : "warning"} hint={formatISODate(today)} />
            <StatCard
              label="Average attendance"
              value={average ? `${average}%` : "—"}
              icon={CalendarCheck}
              tone={average >= 85 ? "success" : average >= 75 ? "warning" : "danger"}
              hint={`${totals.total} marks recorded`}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Semester & section strength</CardTitle>
              <CardDescription>
                Present students out of total enrolled, from each section's latest saved session
                {hodSemester === "all" ? " (all semesters)" : ` (Semester ${hodSemester})`}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sectionStrength.length === 0 ? (
                <EmptyState icon={GraduationCap} title="No sections for this semester" description="Choose another semester or create a section." />
              ) : (
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Batch · Branch · Sem · Section</TableHead>
                        <TableHead>Present today</TableHead>
                        <TableHead>Present (latest)</TableHead>
                        <TableHead>Total students</TableHead>
                        <TableHead>Attendance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sectionStrength.map((row) => {
                        const percent = row.total ? Math.round((row.present / row.total) * 100) : 0;
                        return (
                          <TableRow key={row.section.id}>
                            <TableCell className="font-medium">{row.label || "—"}</TableCell>
                            <TableCell>{row.todayPresent}</TableCell>
                            <TableCell>{row.present}</TableCell>
                            <TableCell>{row.total}</TableCell>
                            <TableCell>
                              <AttendanceBadge value={percent} showLabel />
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

          <Card>
            <CardHeader>
              <CardTitle>Attendance trend</CardTitle>
              <CardDescription>Average attendance across your branch.</CardDescription>
            </CardHeader>
            <CardContent>
              <AttendanceTrendChart data={trend} />
            </CardContent>
          </Card>

          <LowAttendanceList
            students={scopedStudents}
            attendance={visibleAttendance}
            sections={scopedSections}
            classes={scopedClasses}
          />
        </>
      ) : null}

      {tab === "student-attendance" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Student attendance</CardTitle>
              <CardDescription>
                Present, absent and marked days for every student in the selected semester.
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
              {studentAttendanceRows.length} of {scopedStudents.length} students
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
                description="Try another semester or remove the attendance filter."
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
                        <TableCell>
                          {scopedSections.find((section) => section.id === row.student.sectionId)?.name ?? row.student.sectionId}
                        </TableCell>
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

      {tab === "teachers" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Teachers & guardians</CardTitle>
              <CardDescription>Manage guardians and teacher accounts for your branch.</CardDescription>
            </div>
            <Button size="sm" onClick={() => setTgOpen(true)}>
              <Plus className="size-3.5" />
              Create TG
            </Button>
          </CardHeader>
          <CardContent>
            <BulkAccountBar
              count={selectedTgs.length}
              onAction={bulkTgAction}
              onClear={() => setSelectedTgs([])}
            />
            {scopedTgs.length === 0 ? (
              <EmptyState icon={UserCog} title="No teachers for this semester" description={hodSemester === "all" ? "Create a Teacher Guardian account for your branch." : "Choose another semester or create one."} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {scopedTgs.map((teacher) => (
                  <div key={teacher.uid} className="rounded-lg border p-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        aria-label={`Select ${teacher.name}`}
                        checked={selectedTgs.includes(teacher.uid)}
                        onChange={() =>
                          setSelectedTgs((current) =>
                            current.includes(teacher.uid)
                              ? current.filter((uid) => uid !== teacher.uid)
                              : [...current, teacher.uid],
                          )
                        }
                      />
                      <p className="flex-1 text-sm font-medium">{teacher.name}</p>
                      <StatusBadge status={teacher.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{teacher.username}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Batch {teacher.batch ?? "—"} · Sem{" "}
                      {[
                        ...new Set(
                          scopedSections
                            .filter((section) => (section.tgUids ?? []).includes(teacher.uid))
                            .map((section) => scopedClasses.find((item) => item.id === section.classId)?.semester)
                            .filter((value): value is number => Boolean(value)),
                        ),
                      ].join(", ") || "—"}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{teacher.branchName}</p>
                    <div className="mt-2 rounded-lg border border-dashed p-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Assigned sections</p>
                      {visibleSections.filter((sec) => (sec.tgUids ?? []).includes(teacher.uid)).length === 0 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">No sections assigned.</p>
                      ) : (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {visibleSections.filter((sec) => (sec.tgUids ?? []).includes(teacher.uid)).map((sec) => (
                            <span key={sec.id} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]">
                              {sectionLabel(sec, scopedClasses)}
                              <button type="button" title="Unassign" onClick={() => unassignTg(sec.id, teacher.uid)} className="text-rose-600 hover:text-rose-700">×</button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-2">
                        <Select onValueChange={(sectionId) => assignTg(sectionId, teacher.uid)}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Add section…" /></SelectTrigger>
                          <SelectContent>
                            {visibleSections.filter((sec) => !(sec.tgUids ?? []).includes(teacher.uid)).map((sec) => (
                              <SelectItem key={sec.id} value={sec.id}>{sectionLabel(sec, scopedClasses)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => updateTgStatus(teacher.uid, teacher.status === "inactive" ? "active" : "inactive")}>
                        {teacher.status === "inactive" ? "Activate" : "Deactivate"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setEditingUsername(teacher)}>Edit username</Button>
                      <Button variant="outline" size="sm" onClick={() => setResetTarget(teacher)}>Reset password</Button>
                      <Button variant="outline" size="sm" onClick={() => deleteTg(teacher)}>Delete</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "classes" ? (
        <div className="space-y-4">
          {scopedSections.length === 0 && scopedClasses.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No classes yet"
              description="Create a section for your branch."
            />
          ) : null}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleSections.map((section) => (
              <Card key={section.id} className="cursor-pointer hover:bg-accent" onClick={() => router.push(`/hod/sections/${section.id}`)}>
                <CardHeader>
                  <CardTitle>{branch?.name ? `${branch.name} · ` : ""}{section.name}</CardTitle>
                  <CardDescription>
                    {classLabel(scopedClasses.find((c) => c.id === section.classId))} · Section {section.name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p>{section.studentCount} students enrolled</p>
                  <p>{section.tgUids.length} assigned teacher guardian{section.tgUids.length === 1 ? "" : "s"}</p>
                  <p>{section.crUids.length} assigned CR{section.crUids.length === 1 ? "" : "s"}</p>
                  <Button variant="outline" size="sm" onClick={(event) => { event.stopPropagation(); deleteSection(section); }}>
                    Delete section
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            <h3 className="text-sm font-semibold">Classes</h3>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleClasses.map((classDoc) => (
                <Card key={classDoc.id} className="p-3">
                  <CardTitle className="text-sm">{classLabel(classDoc)}</CardTitle>
                  <CardDescription>{scopedSections.filter((s) => s.classId === classDoc.id).length} section{scopedSections.filter((s) => s.classId === classDoc.id).length === 1 ? "" : "s"}</CardDescription>
                  <div className="mt-2 flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setEditingClass(classDoc)}>Edit class</Button>
                    {classDoc.semester < 8 ? (
                      <Button variant="outline" size="sm" onClick={() => promoteClass(classDoc)}>Promote</Button>
                    ) : null}
                    <Button variant="outline" size="sm" onClick={() => deleteClass(classDoc)}>
                      Delete class
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {tab === "students" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-4">
              <div>
                <CardTitle>Students</CardTitle>
                <CardDescription>
                  {studentGroups.total} students grouped by class, semester and section.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={hodSemester === "all" ? "all" : String(hodSemester)}
                  onValueChange={(value) =>
                    setHodSemester(value === "all" ? "all" : Number(value))
                  }
                >
                  <SelectTrigger className="h-9 w-36">
                    <SelectValue placeholder="Semester" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All semesters</SelectItem>
                    {semesterOptions.map((semester) => (
                      <SelectItem key={semester} value={String(semester)}>
                        Semester {semester}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative w-full max-w-xs">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="h-9 pl-9"
                    placeholder="Search name or roll…"
                    value={studentSearch}
                    onChange={(event) => setStudentSearch(event.target.value)}
                  />
                </div>
                <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
                  <Upload className="size-3.5" />
                  Bulk add
                </Button>
                <Button size="sm" onClick={() => setStudentOpen(true)}>
                  <Plus className="size-3.5" />
                  Add student
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {scopedStudents.length === 0 ? (
                <EmptyState icon={Users} title="No students yet" description="Add the first student from your branch." />
              ) : (
                <p className="text-xs text-muted-foreground">
                  Use the cards below to find students section by section.
                </p>
              )}
            </CardContent>
          </Card>

          {studentGroups.groups.map(({ section, cls, rows }) => {
            const expanded = Boolean(expandedSections[section.id]);
            const toggle = () =>
              setExpandedSections((current) => ({ ...current, [section.id]: !expanded }));
            return (
              <Card
                key={section.id}
                className="cursor-pointer select-none transition-colors hover:bg-accent/40"
                onClick={toggle}
              >
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base">
                      {branchCode ? `${branchCode}-` : ""}{cls?.name ?? "Class"} · Sem {cls?.semester ?? "?"}
                    </CardTitle>
                    <CardDescription>
                      Section {branchCode ? `${branchCode}-${section.name}` : section.name} · Batch {section.batch ?? "—"} · {rows.length} student{rows.length === 1 ? "" : "s"} ·{" "}
                      {section.crUids.length} CR · {section.tgUids.length} TG
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={expanded ? "Minimize" : "Maximize"}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggle();
                    }}
                  >
                    {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                  </Button>
                </CardHeader>
                {expanded ? (
                  <CardContent onClick={(event) => event.stopPropagation()}>
                    {rows.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                        No students in this section yet.
                      </p>
                    ) : (
                      <div className="w-full overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Roll number</TableHead>
                              <TableHead>Name</TableHead>
                              <TableHead>Batch</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {rows.map((student) => (
                              <TableRow key={student.id}>
                                <TableCell className="font-medium">{student.rollNumber}</TableCell>
                                <TableCell>{student.name}</TableCell>
                                <TableCell>{student.batch ?? "—"}</TableCell>
                                <TableCell><StatusBadge status={student.status} /></TableCell>
                                <TableCell className="flex gap-2">
                                  <Button variant="outline" size="sm" onClick={() => setEditingStudent(student)}>Edit</Button>
                                  <Button variant="outline" size="sm" onClick={() => deleteStudent(student)}>Delete</Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                ) : null}
              </Card>
            );
          })}

          {studentGroups.unassigned.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Without a section</CardTitle>
                <CardDescription>These students are not linked to any section.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Roll number</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {studentGroups.unassigned.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell className="font-medium">{student.rollNumber}</TableCell>
                        <TableCell>{student.name}</TableCell>
                        <TableCell><StatusBadge status={student.status} /></TableCell>
                        <TableCell className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => setEditingStudent(student)}>Edit</Button>
                          <Button variant="outline" size="sm" onClick={() => deleteStudent(student)}>Delete</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === "parents" ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle>Parents</CardTitle>
              <CardDescription>
                Parent accounts linked to students in your branch. Edit names/mobile numbers or delete accounts.
              </CardDescription>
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
                <Users className="size-3.5" /> Bulk add parents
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

      {tab === "archive" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Archived attendance</CardTitle>
                <CardDescription>
                  Sessions copied to the archive when a class was promoted. View details or delete a group from the server.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={archiveSemester === "all" ? "all" : String(archiveSemester)}
                  onValueChange={(value) => setArchiveSemester(value === "all" ? "all" : Number(value))}
                >
                  <SelectTrigger className="h-9 w-44">
                    <SelectValue placeholder="All archived semesters" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All archived semesters</SelectItem>
                    {archiveSemesters.map((semester) => (
                      <SelectItem key={semester} value={String(semester)}>
                        Semester {semester}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={downloadArchiveExcel} disabled={archiveRows.length === 0}>
                  <Download className="size-4" />
                  Download Excel
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {archiveLoading ? (
                <p className="text-xs text-muted-foreground">Loading archive…</p>
              ) : archiveError ? (
                <EmptyState icon={History} title="Could not load archive" description={archiveError} />
              ) : archiveRows.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No archived data yet"
                  description="Promote a class to its next semester — its old attendance will be saved here."
                />
              ) : (
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Batch · Branch · Sem · Section</TableHead>
                        <TableHead>Sessions</TableHead>
                        <TableHead>Students</TableHead>
                        <TableHead>Present</TableHead>
                        <TableHead>Absent</TableHead>
                        <TableHead>Total marked</TableHead>
                        <TableHead>Attendance</TableHead>
                        <TableHead>Archived at</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {archiveOverallRows.map((row) => (
                        <TableRow key={row.key}>
                          <TableCell className="font-medium">{row.label || "—"}</TableCell>
                          <TableCell>{row.sessions}</TableCell>
                          <TableCell>{row.students}</TableCell>
                          <TableCell>{row.present + row.late}</TableCell>
                          <TableCell>{row.absent}</TableCell>
                          <TableCell>{row.marked}</TableCell>
                          <TableCell><AttendanceBadge value={row.percent} showLabel /></TableCell>
                          <TableCell>{archiveTime(row.archivedAt)}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-2">
                              <Button variant="outline" size="sm" onClick={() => setArchiveDetail(row)}>
                                View details
                              </Button>
                              <Button variant="destructive" size="sm" onClick={() => setArchiveDeleteTarget(row)}>
                                Delete
                              </Button>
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
        </div>
      ) : null}

      <Dialog open={Boolean(archiveDetail)} onOpenChange={(open) => (open ? undefined : setArchiveDetail(null))}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Archived overall details</DialogTitle>
            <DialogDescription>
              {archiveDetail?.label ? `${archiveDetail.label} · ` : ""}
              {archiveDetail?.sessions ?? 0} archived session(s) · {archiveDetail?.marked ?? 0} marked days
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {archiveDetail ? (
              (() => {
                const entries = [...(archiveStudentSummaries.get(archiveDetail.key)?.entries() ?? [])];
                if (!entries.length) {
                  return <p className="text-xs text-muted-foreground">No student marks were saved in these sessions.</p>;
                }
                return (
                  <div className="w-full overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Roll number</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Present</TableHead>
                          <TableHead>Absent</TableHead>
                          <TableHead>Total marked</TableHead>
                          <TableHead>Attendance</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {entries.map(([studentId, counts]) => {
                          const marked = counts.present + counts.late + counts.absent;
                          const percent = marked ? Math.round(((counts.present + counts.late) / marked) * 100) : 0;
                          return (
                            <TableRow key={studentId}>
                              <TableCell className="font-medium">{students.find((student) => student.id === studentId)?.rollNumber ?? "—"}</TableCell>
                              <TableCell>{students.find((student) => student.id === studentId)?.name ?? studentId}</TableCell>
                              <TableCell>{counts.present + counts.late}</TableCell>
                              <TableCell>{counts.absent}</TableCell>
                              <TableCell>{marked}</TableCell>
                              <TableCell><AttendanceBadge value={percent} showLabel /></TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                );
              })()
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArchiveDetail(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveDeleteTarget)}
        onOpenChange={(open) => (open ? undefined : setArchiveDeleteTarget(null))}
        title={`Delete archived Sem ${archiveDeleteTarget?.semester ?? ""} data?`}
        description="This permanently removes the archived attendance for this semester and section from the server. It cannot be undone."
        confirmLabel="Delete from server"
        tone="danger"
        onConfirm={async () => {
          if (!archiveDeleteTarget) return;
          try {
            await deleteArchiveGroup(archiveDeleteTarget);
            setArchiveDeleteTarget(null);
          } catch {
            // toast already shown; keep dialog open for retry
          }
        }}
      />

      {tab === "reports" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Weekly reports</CardTitle>
                <CardDescription>
                  Automatic snapshots of branch attendance. A new report is generated every Monday.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {(weeklyReports.data ?? []).length === 0 ? (
                <EmptyState icon={FileText} title="No weekly reports yet" description="The Monday job will create the first snapshot." />
              ) : (
                <ul className="divide-y">
                  {(weeklyReports.data ?? []).map((report) => (
                    <li key={report.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div>
                        <p className="text-sm font-medium">{report.week}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatISODate(report.startDate)} → {formatISODate(report.endDate)} · {report.rowCount} sessions · {report.studentCount} students
                        </p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => downloadWeekly(report)}>
                        <Download className="size-3.5" />
                        Download Excel
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Branch attendance</CardTitle>
                <CardDescription>Live records from {branch?.name ?? "your branch"}. Filter by section and date, then export exactly what you need.</CardDescription>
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
                    <SelectTrigger className="h-9 w-52"><SelectValue placeholder="All sections" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All sections</SelectItem>
                      {visibleSections.map((section) => (
                        <SelectItem key={section.id} value={section.id}>{sectionLabel(section, scopedClasses)}</SelectItem>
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
                <EmptyState icon={CalendarCheck} title="No sessions yet" description="Attendance marked by the CRs of your sections will appear here." />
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
                      <TableRow key={doc.id} className="cursor-pointer hover:bg-accent" onClick={() => router.push(`/hod/attendance/${encodeURIComponent(doc.id)}`)}>
                        <TableCell>{formatISODate(doc.date)}</TableCell>
                        <TableCell>Sem {semesterOfDoc(doc, sections, classes)}</TableCell>
                        <TableCell>{sections.find((entry) => entry.id === doc.sectionId)?.name ?? doc.sectionId}{doc.periodName ? ` · ${doc.periodName}` : ""}</TableCell>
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
        </div>
      ) : null}

      
      <CreateSectionDialog
        open={sectionOpen}
        onOpenChange={setSectionOpen}
        branchId={user?.branchId ?? ""}
      />
      <CreateStudentDialog
        open={studentOpen}
        onOpenChange={setStudentOpen}
        sections={visibleSections}
        classes={scopedClasses}
      />
      <BulkAddStudentsDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        sections={visibleSections}
        classes={scopedClasses}
      />
      <BulkParentDialog open={bulkParentOpen} onOpenChange={setBulkParentOpen} />
      {editingParent ? (
        <EditParentDialog
          key={editingParent.uid}
          parent={editingParent}
          student={students.find((student) => student.id === editingParent.linkedStudentId)}
          onOpenChange={(open) => (open ? undefined : setEditingParent(null))}
        />
      ) : null}
      <CreateTgDialog
        open={tgOpen}
        onOpenChange={setTgOpen}
        sections={visibleSections}
        classes={scopedClasses}
        collegeId={user?.collegeId}
        batchOptions={batchOptions}
      />
      {editingStudent ? (
        <EditStudentDialog
          key={editingStudent.id}
          student={editingStudent}
          onOpenChange={(open) => (open ? undefined : setEditingStudent(null))}
        />
      ) : null}
      {editingClass ? (
        <EditClassDialog
          key={editingClass.id}
          classDoc={editingClass}
          onOpenChange={(open) => (open ? undefined : setEditingClass(null))}
        />
      ) : null}
      {editingUsername ? (
        <EditUsernameDialog
          key={editingUsername.uid}
          account={editingUsername}
          roleLabel="Teacher Guardian"
          onOpenChange={(open) => (open ? undefined : setEditingUsername(null))}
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
              toast.success("Password reset");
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
        tone={pendingConfirm?.tone}
        onConfirm={() => pendingConfirm?.action() ?? Promise.resolve()}
      />
    </div>
  );
}

// Helper function `EditClassDialog`.
function EditClassDialog({
  classDoc,
  onOpenChange,
}: {
  classDoc: ClassRoom;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = React.useState(classDoc.name);
  const [semester, setSemester] = React.useState(classDoc.semester);
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/classes", {
        method: "PATCH",
        body: JSON.stringify({ classId: classDoc.id, name, semester }),
      });
      toast.success("Class updated");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update class.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit class</DialogTitle>
          <DialogDescription>
            Update the class name and semester. All sections in this class follow the
            new semester in reports.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-class-name">Class name</Label>
            <Input
              id="edit-class-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-class-semester">Semester (1–8)</Label>
            <Input
              id="edit-class-semester"
              type="number"
              min={1}
              max={8}
              required
              value={String(semester)}
              onChange={(event) => setSemester(Number(event.target.value) || 1)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Mutation helper: `CreateSectionDialog` performs a write/change.
function CreateSectionDialog({
  open,
  onOpenChange,
  branchId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
}) {
  const [form, setForm] = React.useState({ name: "", semester: 1 });
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/sections", {
        method: "POST",
        body: JSON.stringify({ name: form.name, semester: form.semester, branchId }),
      });
      toast.success("Section created");
      setForm({ name: "", semester: 1 });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create section.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add section</DialogTitle>
          <DialogDescription>Only section name + semester. A class is created automatically on your branch. Sections hold the shared CR attendance record.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="section-name">Section name</Label>
            <Input id="section-name" required placeholder="e.g. A" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="section-semester">Semester (1–8)</Label>
            <Input id="section-semester" type="number" min={1} max={8} required value={String(form.semester)} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) || 1 })} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !form.name}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create section
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Mutation helper: `CreateStudentDialog` performs a write/change.
function CreateStudentDialog({
  open,
  onOpenChange,
  sections,
  classes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
  classes: ClassRoom[];
}) {
  const [form, setForm] = React.useState({ sectionId: "", name: "", rollNumber: "", batch: "" });
  const [submitting, setSubmitting] = React.useState(false);

  const sectionId = form.sectionId || sections[0]?.id || "";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{
        ok: boolean;
        uid: string;
        username: string;
        initialPassword: string;
      }>("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          role: "student",
          sectionId,
          name: form.name,
          rollNumber: form.rollNumber,
          batch: form.batch,
        }),
      });
      toast.success(`Student created with username ${result.username}`);
      setForm({ sectionId: "", name: "", rollNumber: "", batch: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create student.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add student</DialogTitle>
          <DialogDescription>The initial password equals the roll number (padded to six characters).</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Section</Label>
            <Select value={sectionId} onValueChange={(value) => setForm({ ...form, sectionId: value })}>
              <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
              <SelectContent>
                {sections.map((section) => (
                  <SelectItem key={section.id} value={section.id}>{sectionLabel(section, classes)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="student-name">Full name</Label>
              <Input id="student-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-roll">Roll number</Label>
              <Input id="student-roll" required value={form.rollNumber} onChange={(event) => setForm({ ...form, rollNumber: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-batch">Batch</Label>
              <Input id="student-batch" placeholder="e.g. 2025" value={form.batch} onChange={(event) => setForm({ ...form, batch: event.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !sectionId || !form.name || !form.rollNumber}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create student
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Mutation helper: `CreateTgDialog` performs a write/change.
function CreateTgDialog({
  open,
  onOpenChange,
  sections,
  classes,
  collegeId,
  batchOptions = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
  classes: ClassRoom[];
  collegeId?: string;
  batchOptions?: string[];
}) {
  const [form, setForm] = React.useState({
    name: "",
    username: "",
    password: "",
    batch: "",
    sectionIds: [] as string[],
  });
  const [submitting, setSubmitting] = React.useState(false);
  const generatedUsernameRef = React.useRef("");
  const handleUsername = React.useCallback((username: string) => {
    const previous = generatedUsernameRef.current;
    generatedUsernameRef.current = username;
    setForm((current) => ({
      ...current,
      username,
      password:
        !current.password || current.password === previous
          ? username
          : current.password,
    }));
  }, []);

  const toggleSection = (sectionId: string) => {
    setForm((current) => ({
      ...current,
      sectionIds: current.sectionIds.includes(sectionId)
        ? current.sectionIds.filter((id) => id !== sectionId)
        : [...current.sectionIds, sectionId],
    }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/accounts", {
        method: "POST",
        body: JSON.stringify({ ...form, role: "tg" }),
      });
      toast.success("TG created and assigned");
      setForm({ name: "", username: "", password: "", batch: "", sectionIds: [] });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create TG.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create TG</DialogTitle>
          <DialogDescription>Teachers assigned to sections under your branch.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="tg-name">Full name</Label>
            <Input id="tg-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Batch</Label>
            <Select value={form.batch || "none"} onValueChange={(value) => setForm({ ...form, batch: value === "none" ? "" : value })}>
              <SelectTrigger><SelectValue placeholder="Select batch" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No batch</SelectItem>
                {batchOptions.map((batch) => (
                  <SelectItem key={batch} value={batch}>{batch}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <AutoUsernameField
                active={open}
                role="tg"
                collegeId={collegeId}
                sectionId={form.sectionIds[0]}
                value={form.username}
                onValueChange={handleUsername}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tg-password">Password</Label>
              <Input id="tg-password" required type="text" minLength={6} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Assignable sections</Label>
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-3">
              {sections.map((section) => (
                <label key={section.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.sectionIds.includes(section.id)}
                    onChange={() => toggleSection(section.id)}
                    className="size-4 accent-primary"
                  />
                  <span className="font-medium">{sectionLabel(section, classes)}</span>
                  <span className="text-muted-foreground">{section.studentCount} students</span>
                </label>
              ))}
              {sections.length === 0 ? <p className="text-xs text-muted-foreground">No sections available yet.</p> : null}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !form.name || !form.password || !form.username || form.sectionIds.length === 0}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create TG
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
