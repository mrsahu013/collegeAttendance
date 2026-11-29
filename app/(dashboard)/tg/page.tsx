"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarCheck,
  Download,
  GraduationCap,
  Plus,
  UserCog,
  Users,
} from "lucide-react";

import { AttendanceTrendChart } from "@/components/charts/attendance-trend";
import { AttendanceBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateCrDialog, CreateStudentDialog } from "@/components/dashboard/create-student-dialog";
import { useTgData } from "@/lib/hooks/use-tg";
import { percentage } from "@/lib/hooks/mappers";
import { lastNDates, monthLabel, studentRows } from "@/lib/hooks/analytics";
import * as XLSX from "xlsx";
import { useAuth } from "@/lib/auth-context";
import { StatusBadge } from "@/components/dashboard/badges";


export default function TgPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const { user } = useAuth();
  const { sections, students, users, attendance, loading, error } = useTgData(user);

  const crs = React.useMemo(() => users.filter((entry) => entry.role === "cr"), [users]);

  const average = React.useMemo(() => {
    const marked = attendance.reduce(
      (sum, doc) => sum + doc.summary.present + doc.summary.late + doc.summary.absent,
      0,
    );
    const present = attendance.reduce(
      (sum, doc) => sum + doc.summary.present + doc.summary.late,
      0,
    );
    if (!marked) return 0;
    return Math.round((present / marked) * 100);
  }, [attendance]);

  const trend = React.useMemo(() => {
    // DAY-WISE (not monthly): one bucket per day, last 14 days
    const buckets: Array<{ month: string; attendance: number; target: number }> = [];
    for (const key of lastNDates(14)) {
      const inDay = attendance.filter((doc) => doc.date === key);
      const marked = inDay.reduce((sum, doc) => sum + doc.summary.present + doc.summary.late + doc.summary.absent, 0);
      const present = inDay.reduce((sum, doc) => sum + doc.summary.present + doc.summary.late, 0);
      buckets.push({ month: monthLabel(key), attendance: marked ? Math.round((present / marked) * 100) : 0, target: 85 });
    }
    return buckets;
  }, [attendance]);

  const perStudentRows = studentRows(students, attendance);

  const downloadExcel = () => {
    // Sheet 1: Attendance sessions
    const attendanceRows = attendance.map((doc) => {
      const marked = doc.summary.present + doc.summary.late + doc.summary.absent;
      return {
        Date: doc.date,
        Section: sections.find((s) => s.id === doc.sectionId)?.name ?? doc.sectionId,
        Present: doc.summary.present,
        Late: doc.summary.late,
        Absent: doc.summary.absent,
        Total: marked,
        "Percent (%)": marked ? Math.round(((doc.summary.present + doc.summary.late) / marked) * 100) : 0,
        "Updated by": doc.updatedByName,
      };
    });
    // Sheet 2: Per-student totals
    const studentRowsData = perStudentRows.map((r) => ({
      "Roll number": r.student.rollNumber,
      Name: r.student.name,
      Present: r.present + r.late,
      Absent: r.absent,
      "Total marked days": r.marked,
      "Present percentage (%)": r.percent,
    }));

    // Sheet 3: STUDENT DATE-WISE — one row per student per date (present/absent + percentage)
    const perStudentPercent = new Map(perStudentRows.map((r) => [r.student.id, r.percent]));
    const sectionNameOf = (id: string) => sections.find((sec) => sec.id === id)?.name ?? id;
    const studentDateWise: Array<Record<string, string | number>> = [];
    const sortedAttendance = [...attendance].sort((a, b) => a.date.localeCompare(b.date));
    for (const student of students) {
      for (const doc of sortedAttendance.filter((d) => d.sectionId === student.sectionId)) {
        const status = doc.records[student.id] ?? "unmarked";
        if (status !== "present" && status !== "absent" && status !== "late") continue; // only saved marks
        studentDateWise.push({
          "Roll number": student.rollNumber,
          Name: student.name,
          Date: doc.date,
          Section: sectionNameOf(student.sectionId),
          Status: status === "late" ? "late" : status,
          Present: status === "present" || status === "late" ? 1 : 0,
          Absent: status === "absent" ? 1 : 0,
          "Percent (%)": perStudentPercent.get(student.id) ?? 0,
        });
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attendanceRows), "Attendance");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(studentRowsData), "Per-student");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(studentDateWise), "Student date-wise");
    XLSX.writeFile(wb, `tg-attendance-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

const [crOpen, setCrOpen] = React.useState(false);
  const [studentOpen, setStudentOpen] = React.useState(false);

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
      : tab === "crs"
        ? "CR accounts"
        : tab === "students"
          ? "Students"
          : tab === "attendance"
            ? "Attendance"
            : "Overview";

  const updateCrStatus = async (uid: string, status: "active" | "inactive") => {
    try {
      await apiFetch("/api/accounts", { method: "PATCH", body: JSON.stringify({ uid, status }) });
      toast.success(status === "inactive" ? "CR deactivated" : "CR activated");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not update CR."); }
  };
  const resetCrPassword = async (uid: string) => {
    const password = prompt("New password for this CR (min 6 chars):");
    if (!password) return;
    try {
      await apiFetch("/api/accounts", { method: "PATCH", body: JSON.stringify({ uid, password }) });
      toast.success("CR password reset");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not reset password."); }
  };
  const editStudent = async (studentId: string, currentName: string) => {
    const name = prompt("Student name:", currentName);
    if (name === null || !name.trim()) return;
    try {
      await apiFetch("/api/students", { method: "PATCH", body: JSON.stringify({ studentId, name }) });
      toast.success("Student name updated");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not update student."); }
  };
const deleteCr = async (uid: string) => {
    if (!confirm("Delete this CR account? This cannot be undone.")) return;
    try {
      await apiFetch("/api/accounts", { method: "DELETE", body: JSON.stringify({ uid }) });
      toast.success("CR deleted");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not delete CR."); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Teacher Guardian"
        title={heading}
        description={
          tab === "overview"
            ? "Real-time view of the classes and students you are assigned to supervise."
            : tab === "attendance"
              ? "Live attendance records from your assigned sections."
              : undefined
        }
        actions={
          <div className="flex items-center gap-2">
            {tab === "attendance" ? (
              <Button variant="outline" size="sm" onClick={downloadExcel}>
                <Download className="size-4" />
                Download Excel
              </Button>
            ) : null}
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
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Assigned sections" value={sections.length} icon={GraduationCap} tone="sky" />
            <StatCard label="Students" value={students.length} icon={Users} />
            <StatCard label="CRs" value={crs.length} icon={UserCog} tone="violet" />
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
                    <p className="text-sm font-medium">{section.name}</p>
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
          <CardHeader className="flex-row items-center justify-between">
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
            {crs.length === 0 ? (
              <EmptyState icon={UserCog} title="No CRs yet" description="Create a CR for one of your assigned sections." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {crs.map((cr) => (
                  <div key={cr.uid} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">{cr.name}</p>
                      <StatusBadge status={cr.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{cr.username}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{cr.sectionName ?? cr.branchName ?? "Assigned section"}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => updateCrStatus(cr.uid, cr.status === "inactive" ? "active" : "inactive")}>
                        {cr.status === "inactive" ? "Activate" : "Deactivate"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => resetCrPassword(cr.uid)}>Reset password</Button>
                      <Button variant="outline" size="sm" onClick={() => deleteCr(cr.uid)}>Delete</Button>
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
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Students</CardTitle>
              <CardDescription>Students in your assigned sections.</CardDescription>
            </div>
            <Button size="sm" onClick={() => setStudentOpen(true)}>
              <Plus className="size-3.5" />
              Add student
            </Button>
          </CardHeader>
          <CardContent>
            {students.length === 0 ? (
              <EmptyState icon={Users} title="No students yet" description="Add a student to one of your assigned sections." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Roll number</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Section</TableHead>
                    <TableHead>Present %</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Total marked days</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => {
                    return (
                    <TableRow key={student.id}>
                      <TableCell className="font-medium">{student.rollNumber}</TableCell>
                      <TableCell>{student.name}</TableCell>
                      <TableCell>{sections.find((section) => section.id === student.sectionId)?.name ?? student.sectionId}</TableCell>
                      {(() => { const stat = perStudentRows.find((r) => r.student.id === student.id); return (
                        <>
                          <TableCell><AttendanceBadge value={stat?.percent ?? 0} showLabel /></TableCell>
                          <TableCell>{(stat?.present ?? 0) + (stat?.late ?? 0)}</TableCell>
                          <TableCell>{stat?.absent ?? 0}</TableCell>
                          <TableCell>{stat?.marked ?? 0}</TableCell>
                        </>
                      ); })()}
                      <TableCell><Button variant="outline" size="sm" onClick={() => editStudent(student.id, student.name)}>Edit</Button></TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "attendance" ? (
        <Card>
          <CardHeader>
            <CardTitle>Attendance</CardTitle>
            <CardDescription>Live shared attendance for your sections.</CardDescription>
          </CardHeader>
          <CardContent>
            {attendance.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No attendance yet" description="Marked by the CRs of your assigned sections." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Section</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Late</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Attendance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attendance.slice(0, 20).map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>{doc.date}</TableCell>
                      <TableCell>{sections.find((section) => section.id === doc.sectionId)?.name ?? doc.sectionId}</TableCell>
                      <TableCell>{doc.summary.present}</TableCell>
                      <TableCell>{doc.summary.late}</TableCell>
                      <TableCell>{doc.summary.absent}</TableCell>
                      <TableCell><AttendanceBadge value={percentage(doc.summary)} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      <CreateCrDialog open={crOpen} onOpenChange={setCrOpen} sections={sections} />
      <CreateStudentDialog open={studentOpen} onOpenChange={setStudentOpen} sections={sections} />
    </div>
  );
}
