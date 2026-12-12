"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/admin/page.tsx
 */
/**
 * Super Admin dashboard (tabbed single page).
 * Manages colleges, branches, HODs, all accounts, activity feed,
 * and the guarded workspace reset.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  Download,
  Loader2,
  Plus,
  School,
  Search,
  Trash2,
  UserCog,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

import { useAuth } from "@/lib/auth-context";
import { activityCategoryLabel, isUserActivity } from "@/lib/activity";

import { AdminControlPanel } from "@/components/dashboard/admin-control-panel";
import { RoleBadge, StatusBadge } from "@/components/dashboard/badges";
import { EditUsernameDialog } from "@/components/dashboard/edit-username-dialog";
import { AutoUsernameField } from "@/components/dashboard/auto-username-field";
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
  useActivityLogs,
  useAllClasses,
  useAllSections,
  useAllUsers,
  useBranches,
  useColleges,
} from "@/lib/hooks/use-admin";
import type { Branch, College, Section, UserProfile } from "@/lib/types";
import { formatDate } from "@/lib/utils";
const toDate = (v: unknown): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};

type AccountSortField = "name" | "username" | "role" | "branch" | "section" | "created";

// Helper function `SortHeader`.
function SortHeader({
  label,
  field,
  active,
  asc,
  onClick,
}: {
  label: string;
  field: AccountSortField;
  active: boolean;
  asc: boolean;
  onClick: (field: AccountSortField) => void;
}) {
  return (
    <TableHead>
      <button
        type="button"
        onClick={() => onClick(field)}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        {active ? (
          asc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
        ) : (
          <ArrowUpDown className="size-3 opacity-40" />
        )}
      </button>
    </TableHead>
  );
}

// Helper function `AdminPage`.
export default function AdminPage() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") ?? "overview";
  // Old analytics links now land on the overview: Super Admin no longer tracks attendance.
  const tab = tabParam === "analytics" ? "overview" : tabParam;

  const colleges = useColleges();
  const branches = useBranches();
  const classes = useAllClasses();
  const sections = useAllSections();
  const users = useAllUsers();
  const activity = useActivityLogs();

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
  const [retentionOpen, setRetentionOpen] = React.useState(false);
  const [accountFilter, setAccountFilter] = React.useState<
    "all" | "hod" | "tg" | "cr" | "student" | "parent"
  >("all");
  const [accountSearch, setAccountSearch] = React.useState("");
  const [accountSort, setAccountSort] = React.useState<AccountSortField>("name");
  const [accountSortAsc, setAccountSortAsc] = React.useState(true);
  const [editingEmail, setEditingEmail] = React.useState<UserProfile | null>(null);
  const [editingUsername, setEditingUsername] = React.useState<UserProfile | null>(null);
  const [resetText, setResetText] = React.useState("");
  const [resetting, setResetting] = React.useState(false);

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
  const classList = React.useMemo(() => classes.data ?? [], [classes.data]);
  const userList = React.useMemo(() => users.data ?? [], [users.data]);
  const activityList = React.useMemo(() => activity.data ?? [], [activity.data]);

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

  const classSectionLabel = (profile: UserProfile) => {
    const section = sectionList.find((item) => item.id === profile.sectionId);
    const cls = classList.find(
      (item) => item.id === section?.classId || item.id === profile.classId,
    );
    if (!section && !cls) return "—";
    return `${cls?.name ?? "Class"} · Sem ${cls?.semester ?? "?"} · Section ${section?.name ?? "?"}`;
  };

  const accountRows = React.useMemo(() => {
    const query = accountSearch.trim().toLowerCase();
    const roleOrder: Record<string, number> = {
      admin: 0,
      hod: 1,
      tg: 2,
      cr: 3,
      student: 4,
      parent: 5,
    };
    const rows = userList.filter((profile) => {
      if (accountFilter !== "all" && profile.role !== accountFilter) return false;
      if (!query) return true;
      return [profile.name, profile.username, profile.rollNumber, profile.branchName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });

    const sortValue = (profile: UserProfile): string | number => {
      switch (accountSort) {
        case "username":
          return profile.username.toLowerCase();
        case "role":
          return roleOrder[profile.role] ?? 99;
        case "branch":
          return (profile.branchName ?? "").toLowerCase();
        case "section":
          return classSectionLabel(profile).toLowerCase();
        case "created":
          return toDate(profile.createdAt)?.getTime() ?? 0;
        default:
          return profile.name.toLowerCase();
      }
    };

    return [...rows].sort((a, b) => {
      const av = sortValue(a);
      const bv = sortValue(b);
      const result =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return accountSortAsc ? result : -result;
    });
    // classSectionLabel reads live lists, which are already in these deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userList, accountFilter, accountSearch, accountSort, accountSortAsc, sectionList, classList]);

  const confirmDeleteAccount = (profile: UserProfile) => {
    if (profile.uid === user?.uid) {
      toast.error("You cannot delete your own account.");
      return;
    }
    setPendingConfirm({
      title: `Delete ${profile.name}?`,
      description:
        profile.role === "hod"
          ? "The HOD, its TGs and their CRs will be removed."
          : profile.role === "tg"
            ? "CRs in this teacher's assigned sections will also be removed."
            : "This account will lose access immediately. This cannot be undone.",
      action: async () => {
        try {
          if (profile.role === "student") {
            const studentId = `${profile.sectionId ?? ""}__${String(profile.username ?? "").toLowerCase()}`;
            await apiFetch("/api/students", {
              method: "DELETE",
              body: JSON.stringify({ studentId }),
            });
          } else {
            await apiFetch("/api/accounts", {
              method: "DELETE",
              body: JSON.stringify({ uid: profile.uid }),
            });
          }
          toast.success("Account deleted");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not delete account.");
          throw error;
        }
      },
    });
  };

  const changeSort = (field: AccountSortField) => {
    if (field === accountSort) setAccountSortAsc((value) => !value);
    else {
      setAccountSort(field);
      setAccountSortAsc(true);
    }
  };

  const downloadActivity = () => {
    const sheet = XLSX.utils.json_to_sheet(
      visibleActivity.map((item) => ({
        Time: item.createdAt ?? item.at,
        Role: item.role,
        Category: activityCategoryLabel[item.category],
        Actor: item.actor,
        Action: item.action,
        Target: item.target,
      })),
    );
    const csv = XLSX.utils.sheet_to_csv(sheet);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `user-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    toast.success("Activity export downloaded");
  };

  const loading =
    colleges.loading ||
    branches.loading ||
    classes.loading ||
    sections.loading ||
    users.loading ||
    activity.loading;

  const error =
    colleges.error ||
    branches.error ||
    classes.error ||
    sections.error ||
    users.error ||
    activity.error;

  const stats = React.useMemo(() => {
    const studentCount = userList.filter((user) => user.role === "student").length;
    const staffCount = userList.filter((user) => user.role !== "student" && user.role !== "parent").length;
    return {
      colleges: collegeList.length,
      branches: branchList.length,
      students: studentCount,
      staff: staffCount,
      hods: userList.filter((user) => user.role === "hod").length,
      tgs: userList.filter((user) => user.role === "tg").length,
      crs: userList.filter((user) => user.role === "cr").length,
      parents: userList.filter((user) => user.role === "parent").length,
      sections: sectionList.length,
      classes: classList.length,
    };
  }, [collegeList, branchList, classList, userList, sectionList]);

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
              : tab === "accounts"
                ? "All accounts"
                : tab === "reset"
                  ? "Danger zone"
                  : tab === "activity"
                  ? "User activity"
                  : tab === "control"
                    ? "Control centre"
                    : `Welcome, ${user?.name ?? "admin"}`
        }
        description={
          tab === "colleges"
            ? "Create colleges, add branches and keep the campus hierarchy in one place."
            : tab === "hods"
              ? "Create department heads and assign them to a branch."
              : tab === "accounts"
                ? "Every account on the platform. Filter by role and sort by any column."
                : tab === "reset"
                  ? "Permanently remove every account and record except this Super Admin account."
                  : tab === "activity"
                  ? "Sign-ins, account changes and campus setup, newest first."
                  : tab === "control"
                    ? "Runtime settings, data controls and live system health in one place."
                : "Create colleges and branches, assign HOD accounts and review who is using the platform."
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

      {tab === "control" ? <AdminControlPanel /> : null}

      {tab === "overview" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Colleges" value={stats.colleges} icon={Building2} hint={`${stats.branches} branches`} />
            <StatCard label="Branches" value={stats.branches} icon={School} hint={`${stats.classes} classes`} />
            <StatCard label="Students" value={stats.students} icon={Users} tone="sky" hint={`${stats.sections} sections`} />
            <StatCard label="Staff accounts" value={stats.staff} icon={UserCog} tone="violet" hint={`HOD ${stats.hods} · TG ${stats.tgs} · CR ${stats.crs} · Parent ${stats.parents}`} />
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
                Sign-ins, account changes and campus setup — no attendance marks.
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
                  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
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
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
              <div className="w-full overflow-x-auto">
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
                          <Button variant="outline" size="sm" onClick={() => setEditingUsername(user)}>Edit username</Button>
                          <Button variant="outline" size="sm" onClick={() => setResetTarget(user)}>Reset password</Button>
                          <Button variant="outline" size="sm" onClick={() => deleteHod(user)}>Delete</Button>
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


      {tab === "reset" ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="size-4" />
              Reset workspace
            </CardTitle>
            <CardDescription>
              This deletes all HOD, TG, CR, student and parent accounts, their login
              mappings, students, attendance, history, reports, notifications and all
              colleges/branches/classes/sections. Your Super Admin account stays.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
              <p className="font-semibold">This cannot be undone.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Account users are deleted too. Only this admin login and the platform
                configuration remain.
              </p>
            </div>
            <div className="max-w-sm space-y-2">
              <Label htmlFor="reset-confirm">
                Type <span className="font-mono font-semibold">DELETE ALL DATA</span> to confirm
              </Label>
              <Input
                id="reset-confirm"
                value={resetText}
                onChange={(event) => setResetText(event.target.value)}
                placeholder="DELETE ALL DATA"
              />
            </div>
            <Button
              variant="destructive"
              disabled={resetting || resetText !== "DELETE ALL DATA"}
              onClick={async () => {
                setResetting(true);
                try {
                  const result = await apiFetch<{ removedAccounts: number }>(
                    "/api/admin/reset-data",
                    { method: "DELETE", body: JSON.stringify({ confirm: "DELETE ALL DATA" }) },
                  );
                  toast.success(`${result.removedAccounts} accounts removed. Workspace reset.`);
                  setResetText("");
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not reset workspace.");
                } finally {
                  setResetting(false);
                }
              }}
            >
              {resetting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              Delete all data except admin
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {tab === "accounts" ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle>User accounts</CardTitle>
              <CardDescription>
                {accountRows.length} of {userList.length} accounts shown.
              </CardDescription>
            </div>
            <div className="relative w-full max-w-xs">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search name, username, roll…"
                value={accountSearch}
                onChange={(event) => setAccountSearch(event.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { key: "all", label: "All" },
                { key: "hod", label: "HOD" },
                { key: "tg", label: "TG" },
                { key: "cr", label: "CR" },
                { key: "student", label: "Students" },
                { key: "parent", label: "Parents" },
              ].map((option) => {
                const count =
                  option.key === "all"
                    ? userList.length
                    : userList.filter((profile) => profile.role === option.key).length;
                return (
                  <Button
                    key={option.key}
                    size="sm"
                    variant={accountFilter === option.key ? "default" : "outline"}
                    onClick={() => setAccountFilter(option.key as typeof accountFilter)}
                  >
                    {option.label} ({count})
                  </Button>
                );
              })}
            </div>

            {accountRows.length === 0 ? (
              <EmptyState
                icon={UserRound}
                title="No accounts found"
                description="Try a different role filter or search term."
              />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <SortHeader label="Name" field="name" active={accountSort === "name"} asc={accountSortAsc} onClick={changeSort} />
                    <SortHeader label="Username / Roll" field="username" active={accountSort === "username"} asc={accountSortAsc} onClick={changeSort} />
                    <SortHeader label="Role" field="role" active={accountSort === "role"} asc={accountSortAsc} onClick={changeSort} />
                    <SortHeader label="Branch" field="branch" active={accountSort === "branch"} asc={accountSortAsc} onClick={changeSort} />
                    <SortHeader label="Class / Section" field="section" active={accountSort === "section"} asc={accountSortAsc} onClick={changeSort} />
                    <TableHead>Status</TableHead>
                    <SortHeader label="Created" field="created" active={accountSort === "created"} asc={accountSortAsc} onClick={changeSort} />
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountRows.map((profile) => (
                    <TableRow key={profile.uid}>
                      <TableCell className="font-medium">{profile.name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {profile.rollNumber ?? profile.username}
                      </TableCell>
                      <TableCell><RoleBadge role={profile.role} /></TableCell>
                      <TableCell className="text-muted-foreground">{profile.branchName ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {profile.role === "student" ? classSectionLabel(profile) : "—"}
                      </TableCell>
                      <TableCell><StatusBadge status={profile.status} /></TableCell>
                      <TableCell className="text-muted-foreground">
                        {profile.createdAt ? formatDate(profile.createdAt as Date) : "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingEmail(profile)}
                          >
                            Edit email
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={profile.uid === user?.uid}
                            onClick={() => confirmDeleteAccount(profile)}
                          >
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
      ) : null}

      {tab === "activity" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>User activity</CardTitle>
              <CardDescription>
                Sign-ins, account changes and campus setup, newest first.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetentionOpen(true)}
              >
                Retention
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={downloadActivity}
                disabled={!visibleActivity.length}
              >
                <Download className="size-4" />
                Download CSV
              </Button>
            </div>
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
      <RetentionDialog
        open={retentionOpen}
        onOpenChange={setRetentionOpen}
      />
      {editingEmail ? (
        <EditEmailDialog
          key={editingEmail.uid}
          profile={editingEmail}
          onOpenChange={(open) => (open ? undefined : setEditingEmail(null))}
        />
      ) : null}
      {editingUsername ? (
        <EditUsernameDialog
          key={editingUsername.uid}
          account={editingUsername}
          roleLabel="Head of Department"
          onOpenChange={(open) => (open ? undefined : setEditingUsername(null))}
        />
      ) : null}
    </div>
  );
}


// Helper function `AdminLinksSection`.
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

// Mutation helper: `CreateCollegeDialog` performs a write/change.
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

// Mutation helper: `CreateBranchDialog` performs a write/change.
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

// Mutation helper: `CreateHodDialog` performs a write/change.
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
              <AutoUsernameField
                active={open}
                role="hod"
                collegeId={collegeId}
                sectionId={undefined}
                value={form.username}
                onValueChange={handleUsername}
              />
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
            <Button type="submit" disabled={submitting || !form.branchId || !form.username}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create HOD
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Helper function `EditCollegeDialog`.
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

// Helper function `EditBranchDialog`.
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

// Helper function `RetentionDialog`.
function RetentionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [days, setDays] = React.useState(90);
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{ deleted: number }>("/api/activity", {
        method: "DELETE",
        body: JSON.stringify({ olderThanDays: days }),
      });
      toast.success(`${result.deleted} old activity entr${result.deleted === 1 ? "y" : "ies"} removed`);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not prune activity.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Activity retention</DialogTitle>
          <DialogDescription>
            Permanently remove user-activity entries older than the chosen number of
            days. The nightly job keeps 365 days by default.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="retention-days">Older than (days)</Label>
            <Input
              id="retention-days"
              type="number"
              min={1}
              max={3650}
              required
              value={days}
              onChange={(event) => setDays(Number(event.target.value) || 1)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Remove old entries
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Helper function `EditEmailDialog`.
function EditEmailDialog({
  profile,
  onOpenChange,
}: {
  profile: UserProfile;
  onOpenChange: (open: boolean) => void;
}) {
  const [email, setEmail] = React.useState(profile.email ?? "");
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/accounts", {
        method: "PATCH",
        body: JSON.stringify({ uid: profile.uid, email }),
      });
      toast.success(`Email updated to ${email}`);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update email.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change email</DialogTitle>
          <DialogDescription>
            Change the sign-in email for {profile.name}. The profile page shows the
            stored email, so the change appears everywhere immediately.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-account-email">Email address</Label>
            <Input
              id="edit-account-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !email.trim()}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Save email
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
