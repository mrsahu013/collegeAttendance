"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarCheck,
  GraduationCap,
  Loader2,
  Plus,
  Upload,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { AttendanceTrendChart } from "@/components/charts/attendance-trend";
import { AttendanceBadge, StatusBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiFetch } from "@/lib/api-client";
import { useHodData } from "@/lib/hooks/use-hod";
import { percentage } from "@/lib/hooks/mappers";
import { useAuth } from "@/lib/auth-context";
import type { ClassRoom, Section, Student } from "@/lib/types";
import { BulkAddStudentsDialog, classLabel, sectionLabel } from "@/components/hod/bulk-add-students";

export default function HodPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";
  const router = useRouter();
  const { user } = useAuth();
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

  const [classOpen, setClassOpen] = React.useState(false);
  const [sectionOpen, setSectionOpen] = React.useState(false);
  const [studentOpen, setStudentOpen] = React.useState(false);
  const [tgOpen, setTgOpen] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);

  const branchTgs = React.useMemo(
    () => users.filter((entry) => entry.role === "tg" && entry.branchId === user?.branchId),
    [users, user?.branchId],
  );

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
  const resetTgPassword = async (uid: string) => {
    const password = prompt("New password for this teacher (min 6 chars):");
    if (!password) return;
    try { await apiFetch("/api/accounts", { method: "PATCH", body: JSON.stringify({ uid, password }) }); toast.success("Password reset"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not reset password."); }
  };
  const deleteTg = async (uid: string) => {
    if (!confirm("Delete this teacher account? This cannot be undone.")) return;
    try { await apiFetch("/api/accounts", { method: "DELETE", body: JSON.stringify({ uid }) }); toast.success("Teacher deleted"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not delete teacher."); }
  };


  const totals = React.useMemo(
    () =>
      attendance.reduce(
        (acc, doc) => ({
          present: acc.present + doc.summary.present,
          absent: acc.absent + doc.summary.absent,
          late: acc.late + doc.summary.late,
          total: acc.total + doc.summary.total,
        }),
        { present: 0, absent: 0, late: 0, total: 0 },
      ),
    [attendance],
  );

  const average = React.useMemo(() => {
    const marked = totals.present + totals.late + totals.absent;
    if (!marked) return 0;
    return Math.round(((totals.present + totals.late) / marked) * 100);
  }, [totals]);

  const trend = React.useMemo(() => {
    const buckets: Array<{ month: string; attendance: number; target: number }> = [];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const inMonth = attendance.filter((doc) => doc.date.startsWith(key));
      const marked = inMonth.reduce(
        (sum, doc) => sum + doc.summary.present + doc.summary.late + doc.summary.absent,
        0,
      );
      const present = inMonth.reduce(
        (sum, doc) => sum + doc.summary.present + doc.summary.late,
        0,
      );
      buckets.push({ month: months[date.getMonth()], attendance: marked ? Math.round((present / marked) * 100) : 0, target: 85 });
    }
    return buckets;
  }, [attendance]);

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
                : tab === "reports"
                  ? "Attendance trends and per-section reports for your branch."
                  : "Teacher, section and student overview for your branch."
        }
        actions={
          <>
            {tab === "classes" ? (
              <>
                <Button variant="outline" onClick={() => setSectionOpen(true)}>
                  <Plus className="size-4" /> Add section
                </Button>
                <Button onClick={() => setClassOpen(true)}>
                  <Plus className="size-4" /> Add class
                </Button>
              </>
            ) : null}
            {tab === "students" ? (
              <Button onClick={() => setStudentOpen(true)}>
                <Plus className="size-4" /> Add student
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
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Teachers" value={branchTgs.length} icon={UserCog} tone="violet" hint="in your branch" />
            <StatCard label="Sections" value={sections.length} icon={GraduationCap} tone="sky" hint={`${classes.length} classes`} />
            <StatCard label="Students" value={students.length} icon={Users} hint="in your branch" />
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
              <CardTitle>Attendance trend</CardTitle>
              <CardDescription>Average attendance across your branch.</CardDescription>
            </CardHeader>
            <CardContent>
              <AttendanceTrendChart data={trend} />
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === "teachers" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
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
            {branchTgs.length === 0 ? (
              <EmptyState icon={UserCog} title="No teachers yet" description="Create a Teacher Guardian account for your branch." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {branchTgs.map((teacher) => (
                  <div key={teacher.uid} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">{teacher.name}</p>
                      <StatusBadge status={teacher.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{teacher.username}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{teacher.branchName}</p>
                    <div className="mt-2 rounded-lg border border-dashed p-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Assigned sections</p>
                      {sections.filter((sec) => (sec.tgUids ?? []).includes(teacher.uid)).length === 0 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">No sections assigned.</p>
                      ) : (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {sections.filter((sec) => (sec.tgUids ?? []).includes(teacher.uid)).map((sec) => (
                            <span key={sec.id} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]">
                              {sec.name}
                              <button type="button" title="Unassign" onClick={() => unassignTg(sec.id, teacher.uid)} className="text-rose-600 hover:text-rose-700">×</button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-2">
                        <Select onValueChange={(sectionId) => assignTg(sectionId, teacher.uid)}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Add section…" /></SelectTrigger>
                          <SelectContent>
                            {sections.filter((sec) => !(sec.tgUids ?? []).includes(teacher.uid)).map((sec) => (
                              <SelectItem key={sec.id} value={sec.id}>{sec.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => updateTgStatus(teacher.uid, teacher.status === "inactive" ? "active" : "inactive")}>
                        {teacher.status === "inactive" ? "Activate" : "Deactivate"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => resetTgPassword(teacher.uid)}>Reset password</Button>
                      <Button variant="outline" size="sm" onClick={() => deleteTg(teacher.uid)}>Delete</Button>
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
          {sections.length === 0 && classes.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No classes yet"
              description="Create a class and section for your branch."
              action={
                <Button onClick={() => setClassOpen(true)}>
                  <Plus className="size-4" />
                  Add class
                </Button>
              }
            />
          ) : null}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sections.map((section) => (
              <Card key={section.id} className="cursor-pointer hover:bg-accent" onClick={() => router.push(`/hod/sections/${section.id}`)}>
                <CardHeader>
                  <CardTitle>{section.name}</CardTitle>
                  <CardDescription>
                    {classLabel(classes.find((c) => c.id === section.classId))} · Section {section.name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p>{section.studentCount} students enrolled</p>
                  <p>{section.tgUids.length} assigned teacher guardian{section.tgUids.length === 1 ? "" : "s"}</p>
                  <p>{section.crUids.length} assigned CR{section.crUids.length === 1 ? "" : "s"}</p>
                  <Button variant="outline" size="sm" onClick={(event) => { event.stopPropagation(); deleteSection(section.id); }}>
                    Delete section
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            <h3 className="text-sm font-semibold">Classes</h3>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {classes.map((classDoc) => (
                <Card key={classDoc.id} className="p-3">
                  <CardTitle className="text-sm">{classLabel(classDoc)}</CardTitle>
                  <CardDescription>{sections.filter((s) => s.classId === classDoc.id).length} section{sections.filter((s) => s.classId === classDoc.id).length === 1 ? "" : "s"}</CardDescription>
                  <div className="mt-2 flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => editClass(classDoc.id, classDoc.name, classDoc.semester)}>Edit class</Button>
                    <Button variant="outline" size="sm" onClick={() => deleteClass(classDoc.id)}>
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
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Students</CardTitle>
              <CardDescription>Students added from your branch.</CardDescription>
            </div>
            <div className="flex gap-2">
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
            {students.length === 0 ? (
              <EmptyState icon={Users} title="No students yet" description="Add the first student from your branch." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Roll number</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Section</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student: Student) => (
                    <TableRow key={student.id}>
                      <TableCell className="font-medium">{student.rollNumber}</TableCell>
                      <TableCell>{student.name}</TableCell>
                      <TableCell>{sections.find((entry) => entry.id === student.sectionId)?.name ?? student.sectionId}</TableCell>
                      <TableCell><StatusBadge status={student.status} /></TableCell>
                      <TableCell className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => editStudent(student.id, student.name, student.rollNumber)}>Edit</Button>
                        <Button variant="outline" size="sm" onClick={() => deleteStudent(student.id)}>Delete</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "reports" ? (
        <Card>
          <CardHeader>
            <CardTitle>Branch attendance</CardTitle>
            <CardDescription>Live records from {branch?.name ?? "your branch"}.</CardDescription>
          </CardHeader>
          <CardContent>
            {attendance.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No sessions yet" description="Attendance marked by the CRs of your sections will appear here." />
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
                    <TableRow key={doc.id} className="cursor-pointer hover:bg-accent" onClick={() => router.push(`/hod/attendance/${encodeURIComponent(doc.id)}`)}>
                      <TableCell>{doc.date}</TableCell>
                      <TableCell>{sections.find((entry) => entry.id === doc.sectionId)?.name ?? doc.sectionId}</TableCell>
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

      <CreateClassDialog
        open={classOpen}
        onOpenChange={setClassOpen}
        branchId={user?.branchId ?? ""}
        branchName={branch?.name ?? "your department"}
      />
      <CreateSectionDialog
        open={sectionOpen}
        onOpenChange={setSectionOpen}
        classes={classes.filter((entry) => !user?.branchId || entry.branchId === user.branchId)}
      />
      <CreateStudentDialog
        open={studentOpen}
        onOpenChange={setStudentOpen}
        sections={sections}
        classes={classes}
      />
      <BulkAddStudentsDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        sections={sections}
        classes={classes}
      />
      <CreateTgDialog
        open={tgOpen}
        onOpenChange={setTgOpen}
        sections={sections}
      />
    </div>
  );
}

function deleteSection(sectionId: string) {
  if (!confirm("Delete this section?")) return;
  apiFetch(`/api/sections`, { method: "DELETE", body: JSON.stringify({ sectionId }) })
    .then(() => toast.success("Section deleted"))
    .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to delete section"));
}

const editStudent = async (studentId: string, currentName: string, currentRoll: string) => {
    const name = prompt("Student name:", currentName);
    if (name === null) return;
    const rollNumber = prompt("Roll number:", currentRoll);
    if (rollNumber === null) return;
    if (!name.trim() || !rollNumber.trim()) return;
    try { await apiFetch("/api/students", { method: "PATCH", body: JSON.stringify({ studentId, name, rollNumber }) }); toast.success("Student updated"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not update student."); }
  };
  const deleteStudent = async (studentId: string) => {
    if (!confirm("Delete this student? This cannot be undone.")) return;
    try { await apiFetch("/api/students", { method: "DELETE", body: JSON.stringify({ studentId }) }); toast.success("Student deleted"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not delete student."); }
  };
const editClass = async (classId: string, currentName: string, currentSemester: number) => {
    const name = prompt("Class name:", currentName);
    if (name === null || !name.trim()) return;
    const semester = prompt("Semester (1–8):", String(currentSemester));
    if (semester === null) return;
    try { await apiFetch("/api/classes", { method: "PATCH", body: JSON.stringify({ classId, name, semester: Number(semester) || 1 }) }); toast.success("Class updated"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not update class."); }
  };
function deleteClass(classId: string) {
  if (!confirm("Delete this class?")) return;
  apiFetch(`/api/classes`, { method: "DELETE", body: JSON.stringify({ classId }) })
    .then(() => toast.success("Class deleted"))
    .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to delete class"));
}

function CreateClassDialog({
  open,
  onOpenChange,
  branchId,
  branchName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
  branchName: string;
}) {
  const [form, setForm] = React.useState({ name: "", semester: 1 });
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const classDoc = await apiFetch<{ classId: string }>("/api/classes", {
        method: "POST",
        body: JSON.stringify({ ...form, branchId }),
      });
      await apiFetch("/api/sections", {
        method: "POST",
        body: JSON.stringify({ classId: classDoc.classId, name: `${form.name} A` }),
      });
      toast.success("Class created");
      setForm({ name: "", semester: 1 });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create class.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add class</DialogTitle>
          <DialogDescription>
            Class is created under your department ({branchName}) automatically. Only the class name and semester are needed.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="class-name">Class name</Label>
            <Input id="class-name" required placeholder="e.g. CSE" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="class-semester">Semester (1–8)</Label>
            <Input id="class-semester" type="number" min={1} max={8} required value={String(form.semester)} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) || 1 })} />
          </div>
          <p className="text-[11px] text-muted-foreground">
            A default section &ldquo;{form.name || 'Class'} A&rdquo; is created automatically. Add more sections from the section list.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !branchId || !form.name}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create class
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateSectionDialog({
  open,
  onOpenChange,
  classes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: ClassRoom[];
}) {
  const [form, setForm] = React.useState({ classId: "", name: "" });
  const [submitting, setSubmitting] = React.useState(false);

  const classId = form.classId || classes[0]?.id || "";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/sections", {
        method: "POST",
        body: JSON.stringify({ ...form, classId }),
      });
      toast.success("Section created");
      setForm({ classId: "", name: "" });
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
          <DialogDescription>Sections hold the shared CR attendance record.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Class</Label>
            <Select value={classId} onValueChange={(value) => setForm({ ...form, classId: value })}>
              <SelectTrigger><SelectValue placeholder="Select class" /></SelectTrigger>
              <SelectContent>
                {classes.map((entry) => (
                  <SelectItem key={entry.id} value={entry.id}>{classLabel(entry)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="section-name">Section name</Label>
            <Input id="section-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !classId || !form.name}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create section
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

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
  const [form, setForm] = React.useState({ sectionId: "", name: "", rollNumber: "" });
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
        }),
      });
      toast.success(`Student created with username ${result.username}`);
      setForm({ sectionId: "", name: "", rollNumber: "" });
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

function CreateTgDialog({
  open,
  onOpenChange,
  sections,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
}) {
  const [form, setForm] = React.useState({ name: "", username: "", password: "", sectionIds: [] as string[] });
  const [submitting, setSubmitting] = React.useState(false);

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
      setForm({ name: "", username: "", password: "", sectionIds: [] });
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="tg-username">Username</Label>
              <Input id="tg-username" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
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
                  <span className="font-medium">{section.name}</span>
                  <span className="text-muted-foreground">{section.studentCount} students</span>
                </label>
              ))}
              {sections.length === 0 ? <p className="text-xs text-muted-foreground">No sections available yet.</p> : null}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !form.name || !form.username || !form.password || form.sectionIds.length === 0}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create TG
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
