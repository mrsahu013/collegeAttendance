"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  CalendarCheck,
  Loader2,
  Plus,
  School,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth-context";
import { activityCategoryLabel, isUserActivity } from "@/lib/activity";

import { AttendanceDonut } from "@/components/charts/attendance-donut";
import { BranchBars } from "@/components/charts/branch-bars";
import { AttendanceBadge, RoleBadge, StatusBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { HowItWorks } from "@/components/dashboard/how-it-works";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api-client";
import {
  averageAttendance,
  branchPerformance,
  donutFromTotals,
  totalsFromDocs,
} from "@/lib/hooks/analytics";
import {
  useActivityLogs,
  useAllAttendance,
  useAllClasses,
  useAllSections,
  useAllUsers,
  useBranches,
  useColleges,
} from "@/lib/hooks/use-admin";
import { percentage } from "@/lib/hooks/mappers";
import type { Branch, College, Section, UserProfile } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export default function AdminPage() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "overview";

  const colleges = useColleges();
  const branches = useBranches();
  const classes = useAllClasses();
  const sections = useAllSections();
  const users = useAllUsers();
  const activity = useActivityLogs();
  const attendance = useAllAttendance();

  const [collegeOpen, setCollegeOpen] = React.useState(false);
  const [branchOpen, setBranchOpen] = React.useState(false);
  const [hodOpen, setHodOpen] = React.useState(false);
  const [editingCollege, setEditingCollege] = React.useState<College | null>(null);
  const [editingBranch, setEditingBranch] = React.useState<Branch | null>(null);
  const [resetTarget, setResetTarget] = React.useState<UserProfile | null>(null);
  const [pendingConfirm, setPendingConfirm] = React.useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    action: () => Promise<void>;
  } | null>(null);
  const [activityFilter, setActivityFilter] = React.useState<
    "user" | "attendance" | "all"
  >("user");

  const { user } = useAuth();

  const deleteCollege = (college: College) =>
    setPendingConfirm({
      title: `Delete ${college.name}?`,
      description:
        "This cannot be undone. Delete the college's branches first, then try again.",
      action: async () => {
        try {
          await apiFetch("/api/colleges", {
            method: "DELETE",
            body: JSON.stringify({ collegeId: college.id }),
          });
          toast.success("College deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete college.");
          throw error;
        }
      },
    });

  const deleteBranch = (branch: Branch) =>
    setPendingConfirm({
      title: `Delete ${branch.name}?`,
      description: "This cannot be undone. Existing classes and accounts are not removed.",
      action: async () => {
        try {
          await apiFetch("/api/branches", {
            method: "DELETE",
            body: JSON.stringify({ branchId: branch.id }),
          });
          toast.success("Branch deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete branch.");
          throw error;
        }
      },
    });

  const updateHodStatus = async (uid: string, status: "active" | "inactive") => {
    try {
      await apiFetch("/api/accounts", {
        method: "PATCH",
        body: JSON.stringify({ uid, status }),
      });
      toast.success(status === "inactive" ? "HOD deactivated" : "HOD activated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update HOD.");
    }
  };

  const deleteHod = (hod: UserProfile) =>
    setPendingConfirm({
      title: `Delete ${hod.name}?`,
      description:
        "The HOD account, its TGs and their CRs will be removed. This cannot be undone.",
      action: async () => {
        try {
          await apiFetch("/api/accounts", {
            method: "DELETE",
            body: JSON.stringify({ uid: hod.uid }),
          });
          toast.success("HOD deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete HOD.");
          throw error;
        }
      },
    });

  const collegeList = React.useMemo(() => colleges.data ?? [], [colleges.data]);
  const branchList = React.useMemo(() => branches.data ?? [], [branches.data]);
  const sectionList = React.useMemo(() => sections.data ?? [], [sections.data]);
  const userList = React.useMemo(() => users.data ?? [], [users.data]);
  const activityList = React.useMemo(() => activity.data ?? [], [activity.data]);
  const attendanceList = React.useMemo(() => attendance.data ?? [], [attendance.data]);

  const userActivity = React.useMemo(
    () => activityList.filter((item) => isUserActivity(item.category)),
    [activityList],
  );
  const attendanceActivity = React.useMemo(
    () => activityList.filter((item) => item.category === "attendance"),
    [activityList],
  );
  const visibleActivity =
    activityFilter === "all"
      ? activityList
      : activityFilter === "attendance"
        ? attendanceActivity
        : userActivity;

  const loading =
    colleges.loading ||
    branches.loading ||
    classes.loading ||
    sections.loading ||
    users.loading ||
    attendance.loading;

  const error =
    colleges.error ||
    branches.error ||
    classes.error ||
    sections.error ||
    users.error ||
    attendance.error;

  const stats = React.useMemo(() => {
    const studentCount = userList.filter((user) => user.role === "student").length;
    const staffCount = userList.filter((user) => user.role !== "student").length;
    return {
      colleges: collegeList.length,
      branches: branchList.length,
      students: studentCount,
      staff: staffCount,
      hods: userList.filter((user) => user.role === "hod").length,
      tgs: userList.filter((user) => user.role === "tg").length,
      crs: userList.filter((user) => user.role === "cr").length,
      sections: sectionList.length,
      attendance: averageAttendance(attendanceList),
    };
  }, [collegeList, branchList, userList, sectionList, attendanceList]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading workspace" description="Fetching live records…" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={Activity}
        title="Could not load admin data"
        description={error}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Super Admin"
        title={
          tab === "colleges"
            ? "Colleges & branches"
            : tab === "hods"
              ? "HOD accounts"
              : tab === "analytics"
                ? "Attendance analytics"
                : tab === "activity"
                  ? "User activity"
                  : `Welcome, ${user?.name ?? "admin"}`
        }
        description={
          tab === "colleges"
            ? "Create colleges, add branches and keep the campus hierarchy in one place."
            : tab === "hods"
              ? "Create department heads and assign them to a branch."
              : tab === "analytics"
                ? "Live attendance across every college and branch."
                : tab === "activity"
                  ? "Account, role and campus-setup changes. Attendance marking is reported separately under Attendance analytics."
                  : "Manage colleges, branches, HOD accounts and monitor attendance across the platform."
        }
        actions={
          <>
            {tab === "colleges" ? (
              <>
                <Button variant="outline" onClick={() => setBranchOpen(true)} disabled={!collegeList.length}>
                  <Plus className="size-4" />
                  Add branch
                </Button>
                <Button onClick={() => setCollegeOpen(true)}>
                  <Plus className="size-4" />
                  Add college
                </Button>
              </>
            ) : null}
            {tab === "hods" ? (
              <Button onClick={() => setHodOpen(true)} disabled={!branchList.length}>
                <Plus className="size-4" />
                Create HOD
              </Button>
            ) : null}
          </>
        }
      />

      {tab === "overview" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Colleges" value={stats.colleges} icon={Building2} hint={`${stats.branches} branches`} />
            <StatCard label="Students" value={stats.students} icon={Users} tone="sky" hint={`${stats.sections} sections`} />
            <StatCard label="Staff accounts" value={stats.staff} icon={UserCog} tone="violet" hint={`HOD ${stats.hods} · TG ${stats.tgs} · CR ${stats.crs}`} />
            <StatCard
              label="Average attendance"
              value={stats.attendance ? `${stats.attendance}%` : "—"}
              icon={CalendarCheck}
              tone={stats.attendance >= 85 ? "success" : stats.attendance >= 75 ? "warning" : "danger"}
              hint={`${attendanceList.length} sessions recorded`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard label="HOD" value={stats.hods} icon={UserCog} hint="department heads" />
            <StatCard label="TG" value={stats.tgs} icon={Users} tone="violet" hint="teacher guardians" />
            <StatCard label="CR" value={stats.crs} icon={Users} tone="sky" hint="class representatives" />
          </div>

          <HowItWorks />

          <AdminLinksSection userList={userList} branchList={branchList} sectionList={sectionList} />

          {collegeList.length === 0 ? (
            <EmptyState
              icon={School}
              title="No colleges yet"
              description="Start by creating a college, then add its branches and HOD accounts."
              action={
                <Button onClick={() => setCollegeOpen(true)}>
                  <Plus className="size-4" />
                  Create your first college
                </Button>
              }
            />
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Recent user activity</CardTitle>
              <CardDescription>
                Latest account and setup changes. Attendance marking is reported under
                Attendance analytics.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {userActivity.length === 0 ? (
                <EmptyState icon={Activity} title="No user activity yet" description="Account and setup actions will appear here as your team builds the platform." />
              ) : (
                <ul className="space-y-3">
                  {userActivity.slice(0, 6).map((item) => (
                    <li key={item.id} className="flex items-start gap-3 rounded-lg border px-3 py-2.5">
                      <span className="mt-1 size-2 rounded-full bg-primary" />
                      <div className="min-w-0">
                        <p className="text-sm">
                          <span className="font-medium">{item.actor}</span> {item.action}{" "}
                          <span className="text-muted-foreground">{item.target}</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">{item.at}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === "colleges" ? (
        <div className="space-y-4">
          {collegeList.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No colleges yet"
              description="Create a college to begin building your campus hierarchy."
              action={
                <Button onClick={() => setCollegeOpen(true)}>
                  <Plus className="size-4" />
                  Add college
                </Button>
              }
            />
          ) : (
            collegeList.map((college) => {
              const collegeBranches = branchList.filter((branch) => branch.collegeId === college.id);
              return (
                <Card key={college.id}>
                  <CardHeader className="flex-row items-start justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        {college.name}
                        <StatusBadge status={college.status} />
                      </CardTitle>
                      <CardDescription>
                        {college.code} · {college.city} · {collegeBranches.length} branch{collegeBranches.length === 1 ? "" : "es"}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditingCollege(college)}>Edit</Button>
                      <Button variant="outline" size="sm" onClick={() => deleteCollege(college)}>Delete</Button>
                      <Button variant="outline" size="sm" onClick={() => setBranchOpen(true)}>
                        <Plus className="size-3.5" />
                        Branch
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {collegeBranches.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                        No branches in this college yet.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {collegeBranches.map((branch) => (
                          <div key={branch.id} className="rounded-lg border p-3">
                            <p className="text-sm font-medium">{branch.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {branch.code}
                              {branch.hodName ? ` · HOD ${branch.hodName}` : " · HOD not assigned"}
                            </p>
                            <div className="mt-2 flex gap-2">
                              <Button variant="outline" size="sm" onClick={() => setEditingBranch(branch)}>Edit</Button>
                              <Button variant="outline" size="sm" onClick={() => deleteBranch(branch)}>Delete</Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {tab === "hods" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>HOD accounts</CardTitle>
              <CardDescription>Department heads can create TGs, CRs and students.</CardDescription>
            </div>
            <Button size="sm" onClick={() => setHodOpen(true)} disabled={!branchList.length}>
              <Plus className="size-3.5" />
              Create HOD
            </Button>
          </CardHeader>
          <CardContent>
            {userList.filter((user) => user.role === "hod").length === 0 ? (
              <EmptyState
                icon={UserCog}
                title="No HOD accounts"
                description={
                  branchList.length
                    ? "Create a department head for one of your branches."
                    : "Add a branch first, then create its HOD."
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Username</TableHead>
                    <TableHead>Branch</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {userList
                    .filter((user) => user.role === "hod")
                    .map((user) => (
                      <TableRow key={user.uid}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell className="text-muted-foreground">{user.username}</TableCell>
                        <TableCell>{user.branchName ?? "—"}</TableCell>
                        <TableCell><StatusBadge status={user.status} /></TableCell>
                        <TableCell className="text-muted-foreground">
                          {user.createdAt ? formatDate(user.createdAt as Date) : "—"}
                        </TableCell>
                        <TableCell className="flex flex-wrap gap-2">
                          <Button variant="outline" size="sm" onClick={() => updateHodStatus(user.uid, user.status === "inactive" ? "active" : "inactive")}>{user.status === "inactive" ? "Activate" : "Deactivate"}</Button>
                          <Button variant="outline" size="sm" onClick={() => setResetTarget(user)}>Reset password</Button>
                          <Button variant="outline" size="sm" onClick={() => deleteHod(user)}>Delete</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "analytics" ? (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Branch performance</CardTitle>
                <CardDescription>Average attendance by branch.</CardDescription>
              </CardHeader>
              <CardContent>
                {branchPerformance(attendanceList, branchList).length === 0 ? (
                  <EmptyState icon={BarChart3} title="No attendance recorded" description="Branch comparison appears once CRs start marking attendance." />
                ) : (
                  <BranchBars data={branchPerformance(attendanceList, branchList)} />
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Attendance split</CardTitle>
                <CardDescription>All recorded marks across the platform.</CardDescription>
              </CardHeader>
              <CardContent>
                {(() => {
                  const donut = donutFromTotals(totalsFromDocs(attendanceList));
                  return <AttendanceDonut data={donut.data} total={donut.total} />;
                })()}
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Recent sessions</CardTitle>
              <CardDescription>Latest attendance documents across all sections.</CardDescription>
            </CardHeader>
            <CardContent>
              {attendanceList.length === 0 ? (
                <EmptyState icon={CalendarCheck} title="No sessions yet" description="Attendance marked by CRs will appear here." />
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
                      <TableHead>Updated by</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceList.slice(0, 12).map((doc) => {
                      const section = sectionList.find((entry) => entry.id === doc.sectionId);
                      return (
                        <TableRow key={doc.id}>
                          <TableCell>{doc.date}</TableCell>
                          <TableCell>{section ? `${section.name}` : doc.sectionId}</TableCell>
                          <TableCell>{doc.summary.present}</TableCell>
                          <TableCell>{doc.summary.late}</TableCell>
                          <TableCell>{doc.summary.absent}</TableCell>
                          <TableCell><AttendanceBadge value={percentage(doc.summary)} /></TableCell>
                          <TableCell className="text-muted-foreground">{doc.updatedByName || "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "activity" ? (
        <Card>
          <CardHeader>
            <CardTitle>User activity</CardTitle>
            <CardDescription>
              Account, role and campus-setup changes. Attendance marking is kept
              separately so account work is never buried under daily marks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={activityFilter === "user" ? "default" : "outline"}
                onClick={() => setActivityFilter("user")}
              >
                User &amp; setup ({userActivity.length})
              </Button>
              <Button
                size="sm"
                variant={activityFilter === "attendance" ? "default" : "outline"}
                onClick={() => setActivityFilter("attendance")}
              >
                Attendance ({attendanceActivity.length})
              </Button>
              <Button
                size="sm"
                variant={activityFilter === "all" ? "default" : "outline"}
                onClick={() => setActivityFilter("all")}
              >
                All ({activityList.length})
              </Button>
            </div>

            {visibleActivity.length === 0 ? (
              <EmptyState
                icon={Activity}
                title={activityFilter === "attendance" ? "No attendance activity yet" : "No user activity yet"}
                description={
                  activityFilter === "attendance"
                    ? "Attendance marks will appear here once CRs start marking sessions."
                    : "Account creation, edits, deactivations and campus setup will appear here."
                }
              />
            ) : (
              <ul className="divide-y">
                {visibleActivity.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 py-3">
                    <RoleBadge role={item.role} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-medium">{item.actor}</span> {item.action}{" "}
                        <span className="text-muted-foreground">{item.target}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">{item.at}</p>
                    </div>
                    <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {activityCategoryLabel[item.category]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <CreateCollegeDialog
        open={collegeOpen}
        onOpenChange={setCollegeOpen}
      />
      <CreateBranchDialog
        open={branchOpen}
        onOpenChange={setBranchOpen}
        colleges={collegeList}
      />
      <CreateHodDialog
        open={hodOpen}
        onOpenChange={setHodOpen}
        colleges={collegeList}
        branches={branchList}
      />
      {editingCollege ? (
        <EditCollegeDialog
          key={editingCollege.id}
          college={editingCollege}
          onOpenChange={(open) => (open ? undefined : setEditingCollege(null))}
        />
      ) : null}
      {editingBranch ? (
        <EditBranchDialog
          key={editingBranch.id}
          branch={editingBranch}
          onOpenChange={(open) => (open ? undefined : setEditingBranch(null))}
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
        onConfirm={() => pendingConfirm?.action() ?? Promise.resolve()}
      />
    </div>
  );
}


function AdminLinksSection({
  userList,
  branchList,
  sectionList,
}: {
  userList: UserProfile[];
  branchList: Branch[];
  sectionList: Section[];
}) {
  const userByUid = (uid: string) => userList.find((u) => u.uid === uid);
  const hods = userList.filter((u) => u.role === "hod");
  const tgs = userList.filter((u) => u.role === "tg");
  const crs = userList.filter((u) => u.role === "cr");

  // TG -> HOD (same branch; HOD is branch's hodUid or role=hod in branch)
  const hodOfBranch = (branchId?: string) => {
    if (!branchId) return null;
    const branch = branchList.find((b) => b.id === branchId);
    if (branch?.hodUid) return userByUid(branch.hodUid) ?? null;
    return hods.find((h) => h.branchId === branchId) ?? null;
  };
  // CR -> TG (section.tgUids)
  const tgOfCr = (cr: UserProfile) => {
    const sec = sectionList.find((s) => s.id === cr.sectionId);
    const tgUids = sec?.tgUids ?? [];
    return tgUids.map((uid) => userByUid(uid)).filter(Boolean);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">TG → HOD links</CardTitle>
          <CardDescription>Which TG is linked to which HOD.</CardDescription>
        </CardHeader>
        <CardContent>
          {tgs.length === 0 ? (
            <p className="text-xs text-muted-foreground">No TGs yet.</p>
          ) : (
            <div className="space-y-2">
              {tgs.map((tg) => {
                const hod = hodOfBranch(tg.branchId);
                return (
                  <div key={tg.uid} className="flex items-center justify-between rounded-lg border p-2 text-xs">
                    <span className="font-medium">{tg.name} <span className="text-muted-foreground">({tg.username})</span></span>
                    <span className="text-muted-foreground">→ {hod ? `${hod.name} (${hod.username})` : "no HOD"}</span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">CR → TG links</CardTitle>
          <CardDescription>Which CR is linked to which TG.</CardDescription>
        </CardHeader>
        <CardContent>
          {crs.length === 0 ? (
            <p className="text-xs text-muted-foreground">No CRs yet.</p>
          ) : (
            <div className="space-y-2">
              {crs.map((cr) => {
                const linked = tgOfCr(cr);
                return (
                  <div key={cr.uid} className="flex items-center justify-between rounded-lg border p-2 text-xs">
                    <span className="font-medium">{cr.name} <span className="text-muted-foreground">({cr.username})</span></span>
                    <span className="text-muted-foreground">→ {linked.length ? linked.map((tg) => `${tg?.name} (${tg?.username})`).join(", ") : "no TG"}</span>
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

function CreateCollegeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [form, setForm] = React.useState({ name: "", code: "", city: "" });
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/colleges", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast.success("College created");
      setForm({ name: "", code: "", city: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create college.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add college</DialogTitle>
          <DialogDescription>Create a college to hold branches, classes and accounts.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="college-name">College name</Label>
            <Input id="college-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="college-code">Code</Label>
              <Input id="college-code" required placeholder="SIRT" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="college-city">City</Label>
              <Input id="college-city" required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create college
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateBranchDialog({
  open,
  onOpenChange,
  colleges,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  colleges: College[];
}) {
  const [form, setForm] = React.useState({ collegeId: "", name: "", code: "" });
  const [submitting, setSubmitting] = React.useState(false);

  const collegeId = form.collegeId || colleges[0]?.id || "";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/branches", {
        method: "POST",
        body: JSON.stringify({ ...form, collegeId }),
      });
      toast.success("Branch created");
      setForm({ collegeId: "", name: "", code: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create branch.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add branch</DialogTitle>
          <DialogDescription>Branches belong to a college and are led by an HOD.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>College</Label>
            <Select value={collegeId} onValueChange={(value) => setForm({ ...form, collegeId: value })}>
              <SelectTrigger><SelectValue placeholder="Select college" /></SelectTrigger>
              <SelectContent>
                {colleges.map((college) => (
                  <SelectItem key={college.id} value={college.id}>{college.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="branch-name">Branch name</Label>
              <Input id="branch-name" required placeholder="Computer Science" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="branch-code">Code</Label>
              <Input id="branch-code" required placeholder="CSE" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !collegeId}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create branch
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateHodDialog({
  open,
  onOpenChange,
  colleges,
  branches,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  colleges: College[];
  branches: Branch[];
}) {
  const [form, setForm] = React.useState({
    name: "",
    username: "",
    password: "",
    collegeId: "",
    branchId: "",
  });
  const [submitting, setSubmitting] = React.useState(false);

  const collegeId = form.collegeId || colleges[0]?.id || "";

  const filteredBranches = branches.filter((branch) => branch.collegeId === collegeId);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/accounts", {
        method: "POST",
        body: JSON.stringify({ ...form, collegeId, role: "hod" }),
      });
      toast.success("HOD account created");
      setForm({ name: "", username: "", password: "", collegeId, branchId: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create HOD.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create HOD account</DialogTitle>
          <DialogDescription>The HOD signs in with this username and password.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="hod-name">Full name</Label>
            <Input id="hod-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="hod-username">Username</Label>
              <Input id="hod-username" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hod-password">Password</Label>
              <Input id="hod-password" required type="text" minLength={6} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>College</Label>
              <Select
                value={collegeId}
                onValueChange={(value) => setForm({ ...form, collegeId: value, branchId: "" })}
              >
                <SelectTrigger><SelectValue placeholder="Select college" /></SelectTrigger>
                <SelectContent>
                  {colleges.map((college) => (
                    <SelectItem key={college.id} value={college.id}>{college.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Branch</Label>
              <Select value={form.branchId} onValueChange={(value) => setForm({ ...form, branchId: value })}>
                <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                <SelectContent>
                  {filteredBranches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !form.branchId}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create HOD
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditCollegeDialog({
  college,
  onOpenChange,
}: {
  college: College;
  onOpenChange: (open: boolean) => void;
}) {
  const [form, setForm] = React.useState({
    name: college.name,
    code: college.code,
    city: college.city,
  });
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/colleges", {
        method: "PATCH",
        body: JSON.stringify({
          collegeId: college.id,
          name: form.name,
          code: form.code,
          city: form.city,
        }),
      });
      toast.success("College updated");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update college.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit college</DialogTitle>
          <DialogDescription>Update the college name, code or city.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-college-name">College name</Label>
            <Input
              id="edit-college-name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-college-code">Code</Label>
              <Input
                id="edit-college-code"
                required
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-college-city">City</Label>
              <Input
                id="edit-college-city"
                required
                value={form.city}
                onChange={(event) => setForm({ ...form, city: event.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditBranchDialog({
  branch,
  onOpenChange,
}: {
  branch: Branch;
  onOpenChange: (open: boolean) => void;
}) {
  const [form, setForm] = React.useState({ name: branch.name, code: branch.code });
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/branches", {
        method: "PATCH",
        body: JSON.stringify({ branchId: branch.id, name: form.name, code: form.code }),
      });
      toast.success("Branch updated");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update branch.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit branch</DialogTitle>
          <DialogDescription>Update the branch name or code.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-branch-name">Branch name</Label>
              <Input
                id="edit-branch-name"
                required
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-branch-code">Code</Label>
              <Input
                id="edit-branch-code"
                required
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
