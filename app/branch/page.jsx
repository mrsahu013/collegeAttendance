// app/branch/page.jsx
// HOD workspace: every class and TG in the HOD's college + branch.
"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "@/lib/firebase";
import { getLocalDate } from "@/lib/dateUtils";
import { apiFetch } from "@/lib/apiClient";
import { displayLogin } from "@/lib/roles";
import {
  useCRDashboard,
  useToast,
  authLoadingScreen,
} from "@/lib/useCRDashboard";
import { useClassSummaries } from "@/lib/useClassSummaries";
import AppShell from "../components/AppShell";
import ClassCard from "../components/ClassCard";
import CreateClassForm from "../components/CreateClassForm";
import PasswordResetDialog from "../components/PasswordResetDialog";
import SectionRoster from "../components/SectionRoster";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";
const smallBtn =
  "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50";

function StatCard({ label, value, tone = "cyan" }) {
  const colors = {
    cyan: "text-cyan-400",
    emerald: "text-emerald-400",
    amber: "text-amber-400",
    purple: "text-purple-400",
  };
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
      <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
        {label}
      </p>
      <p className={`text-2xl font-extrabold mt-1 ${colors[tone] || colors.cyan}`}>
        {value}
      </p>
    </div>
  );
}

function CreateTGForm({ onCreated, showToast }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", username: "", password: "" });
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await apiFetch("/api/accounts", {
        body: {
          role: "tg",
          name: form.name.trim(),
          username: form.username.trim().toLowerCase(),
          password: form.password,
        },
      });
      showToast(`TG account created: @${result.username}`);
      setForm({ name: "", username: "", password: "" });
      setOpen(false);
      await onCreated?.();
    } catch (err) {
      showToast(err?.message || "Could not create the TG account.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-slate-200">
            Add a Teacher Guardian
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            TGs are added to your branch and can create CRs for their own
            classes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-cyan-500 hover:text-slate-950 transition-colors"
        >
          {open ? "Close form" : "+ New TG"}
        </button>
      </div>

      {open && (
        <form onSubmit={submit} className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Full name
            </span>
            <input
              type="text"
              value={form.name}
              onChange={set("name")}
              maxLength={80}
              required
              className={field}
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Username
            </span>
            <input
              type="text"
              value={form.username}
              onChange={set("username")}
              placeholder="3-30 chars, no spaces"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              minLength={3}
              maxLength={30}
              required
              className={`${field} font-mono`}
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Password
            </span>
            <input
              type="password"
              value={form.password}
              onChange={set("password")}
              autoComplete="new-password"
              minLength={6}
              maxLength={128}
              required
              className={field}
            />
          </label>
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={saving}
              className="bg-slate-800 border border-slate-700 text-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-700 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Creating..." : "Create TG account"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function TeacherCard({
  teacher,
  classCount,
  busy,
  onReset,
  onDelete,
  onToggleActive,
}) {
  const active = teacher.active !== false;
  return (
    <div className="border border-slate-800 bg-slate-950/60 rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-100 break-words">
            {teacher.name}
          </p>
          <p className="text-xs font-mono text-cyan-400 mt-0.5 break-all">
            {displayLogin(teacher)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {teacher.collegeName || "—"} &middot; {teacher.branch || "—"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="bg-slate-800 text-slate-300 border border-slate-700 px-2.5 py-0.5 rounded-full font-semibold">
            {classCount} class{classCount === 1 ? "" : "es"}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-semibold border ${
              active
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                : "bg-rose-500/15 text-rose-400 border-rose-500/30"
            }`}
          >
            {active ? "Active" : "Disabled"}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onReset(teacher)}
          className={`${smallBtn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
        >
          Reset password
        </button>
        <button
          type="button"
          onClick={() => onToggleActive(teacher)}
          disabled={busy}
          className={`${smallBtn} ${
            active
              ? "bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500 hover:text-slate-950"
              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500 hover:text-white"
          }`}
        >
          {active ? "Disable" : "Enable"}
        </button>
        <button
          type="button"
          onClick={() => onDelete(teacher)}
          disabled={busy}
          className={`${smallBtn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

export default function BranchPage() {
  const { user, loadingAuth, role, staff } = useCRDashboard();
  const { toast, showToast } = useToast();

  const [classIds, setClassIds] = useState([]);
  const [staffRows, setStaffRows] = useState([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [listError, setListError] = useState("");
  const [tab, setTab] = useState("classes");
  const [search, setSearch] = useState("");

  const [pwTarget, setPwTarget] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [busyUid, setBusyUid] = useState("");
  const [assigningUid, setAssigningUid] = useState("");
  const [deletingUid, setDeletingUid] = useState("");

  const {
    rows,
    loading: loadingClasses,
    error: classError,
    reload: reloadClasses,
  } = useClassSummaries(classIds);

  const loadLists = useCallback(async () => {
    if (!staff?.deptKey) {
      setLoadingLists(false);
      return;
    }
    setLoadingLists(true);
    setListError("");
    try {
      const [classSnap, staffSnap] = await Promise.all([
        get(ref(db, `deptClasses/${staff.deptKey}`)),
        get(ref(db, `deptStaff/${staff.deptKey}`)),
      ]);
      const ids = classSnap.exists() ? Object.keys(classSnap.val() || {}) : [];
      const staffIds = staffSnap.exists()
        ? Object.keys(staffSnap.val() || {})
        : [];

      const records = await Promise.all(
        staffIds.map(async (uid) => {
          try {
            const snap = await get(ref(db, `staff/${uid}`));
            return snap.exists() ? { uid, ...snap.val() } : null;
          } catch {
            return null;
          }
        }),
      );

      setClassIds(ids);
      setStaffRows(records.filter(Boolean));
    } catch (err) {
      console.error(err);
      setListError(err?.message || "Could not load your branch.");
    } finally {
      setLoadingLists(false);
    }
  }, [staff]);

  useEffect(() => {
    // Load once after mount without a synchronous cascade in the effect.
    Promise.resolve().then(loadLists);
  }, [loadLists]);

  const teachers = useMemo(
    () =>
      staffRows
        .filter((s) => s.role === "tg")
        .sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [staffRows],
  );
  const activeTeachers = useMemo(
    () => teachers.filter((t) => t.active !== false),
    [teachers],
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(({ profile, uid }) =>
      [
        profile.name,
        profile.crName,
        profile.crRollNumber,
        profile.section,
        profile.tgName,
        profile.crUsername,
        profile.collegeName,
        profile.branch,
        uid,
      ].some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const today = getLocalDate();
  const markedToday = rows.filter(({ history }) =>
    Object.values(history || {}).some((sem) => sem && sem[today]),
  ).length;
  const totalStudents = rows.reduce(
    (sum, row) => sum + (row.studentCount || 0),
    0,
  );

  const error = listError || classError;

  const refreshAll = useCallback(async () => {
    await loadLists();
    reloadClasses();
  }, [loadLists, reloadClasses]);

  const openReset = (uid, name) => setPwTarget({ uid, name });

  const submitNewPassword = async (password) => {
    if (!pwTarget) return;
    setPwBusy(true);
    try {
      await apiFetch("/api/accounts", {
        method: "PATCH",
        body: { uid: pwTarget.uid, action: "password", password },
      });
      showToast(`Password updated for ${pwTarget.name}.`);
      setPwTarget(null);
    } finally {
      setPwBusy(false);
    }
  };

  const assignClass = async (classId, tgUid) => {
    setAssigningUid(classId);
    try {
      await apiFetch("/api/accounts/assign", {
        body: { classId, tgUid: tgUid || null },
      });
      showToast(tgUid ? "Teacher Guardian assigned." : "Teacher Guardian removed.");
      await refreshAll();
    } catch (err) {
      showToast(err?.message || "Could not assign the class.", "error");
    } finally {
      setAssigningUid("");
    }
  };

  const deleteClass = async (classId, profile) => {
    if (
      !confirm(
        `Delete ${profile.name || `Section ${profile.section}`}?\n\nThis removes its students, attendance and CR login. This cannot be undone.`,
      )
    )
      return;
    setDeletingUid(classId);
    try {
      await apiFetch("/api/classes", {
        method: "DELETE",
        body: { classId },
      });
      showToast("Class deleted.");
      await refreshAll();
    } catch (err) {
      showToast(err?.message || "Could not delete the class.", "error");
    } finally {
      setDeletingUid("");
    }
  };

  const deleteTeacher = async (teacher) => {
    if (
      !confirm(
        `Delete the TG account for ${teacher.name}?\n\nTheir login is removed. A TG with classes must be reassigned first.`,
      )
    )
      return;
    setBusyUid(teacher.uid);
    try {
      await apiFetch("/api/accounts", {
        method: "DELETE",
        body: { uid: teacher.uid },
      });
      showToast("TG account deleted.");
      await refreshAll();
    } catch (err) {
      showToast(err?.message || "Could not delete the TG.", "error");
    } finally {
      setBusyUid("");
    }
  };

  const toggleTeacherActive = async (teacher) => {
    const active = teacher.active === false;
    setBusyUid(teacher.uid);
    try {
      await apiFetch("/api/accounts", {
        method: "PATCH",
        body: { uid: teacher.uid, action: "active", active },
      });
      showToast(active ? "TG enabled." : "TG disabled.");
      await loadLists();
    } catch (err) {
      showToast(err?.message || "Could not update the TG.", "error");
    } finally {
      setBusyUid("");
    }
  };

  if (loadingAuth) return authLoadingScreen;
  if (!user || role !== "hod" || !staff) return null;

  return (
    <AppShell
      title="My branch"
      subtitle={`${staff.collegeName || "—"} · ${staff.branch || "—"}`}
      toast={toast}
    >
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Classes" value={rows.length} />
        <StatCard label="Students" value={totalStudents} tone="emerald" />
        <StatCard label="Marked today" value={`${markedToday} / ${rows.length}`} tone="amber" />
        <StatCard label="Teachers" value={activeTeachers.length} tone="purple" />
      </section>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-rose-300 break-words">{error}</p>
          <button
            type="button"
            onClick={refreshAll}
            className={`${smallBtn} bg-rose-500/10 text-rose-300 border-rose-500/40 hover:bg-rose-500 hover:text-white`}
          >
            Try again
          </button>
        </div>
      )}

      <CreateClassForm
        teachers={activeTeachers}
        onCreated={refreshAll}
        showToast={showToast}
        title="Add a class"
        note="Students and the TG can be added below."
      />

      <CreateTGForm onCreated={refreshAll} showToast={showToast} />

      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: "classes", label: `Classes (${rows.length})` },
          { id: "students", label: "Students" },
          { id: "teachers", label: `Teachers (${teachers.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
              tab === t.id
                ? "bg-cyan-500 text-slate-950"
                : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "classes" && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <input
              type="search"
              placeholder="Search by class, section, CR, roll, TG or ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:max-w-md bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={refreshAll}
              disabled={loadingClasses || loadingLists}
              className={`${smallBtn} self-start bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
            >
              {loadingClasses || loadingLists ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {(loadingClasses || loadingLists) && rows.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-10">
              Loading classes...
            </p>
          ) : filteredRows.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-300">
                {rows.length === 0 ? "No classes yet" : "No matching classes"}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {rows.length === 0
                  ? "Create a class above, add its students, then assign a TG. The TG creates the CR."
                  : "Try a different search."}
              </p>
            </div>
          ) : (
            filteredRows.map((row) => (
              <ClassCard
                key={row.uid}
                row={row}
                teachers={activeTeachers}
                onAssign={assignClass}
                onReset={(uid, profile) =>
                  openReset(uid, profile.crName || profile.name)
                }
                onDelete={deleteClass}
                assigning={assigningUid === row.uid}
                deleting={deletingUid === row.uid}
              />
            ))
          )}
        </section>
      )}

      {tab === "students" && (
        <SectionRoster
          rows={rows}
          teachers={activeTeachers}
          loading={loadingClasses}
          showToast={showToast}
          onChanged={reloadClasses}
          onAssign={assignClass}
          assigningUid={assigningUid}
        />
      )}

      {tab === "teachers" && (
        <section className="space-y-3">
          {teachers.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-300">
                No Teacher Guardians yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Add one with the form above.
              </p>
            </div>
          ) : (
            teachers.map((teacher) => (
              <TeacherCard
                key={teacher.uid}
                teacher={teacher}
                classCount={
                  rows.filter((r) => r.profile.tgUid === teacher.uid).length
                }
                busy={busyUid === teacher.uid}
                onReset={(t) => openReset(t.uid, t.name)}
                onDelete={deleteTeacher}
                onToggleActive={toggleTeacherActive}
              />
            ))
          )}
        </section>
      )}

      <PasswordResetDialog
        open={!!pwTarget}
        targetName={pwTarget?.name}
        busy={pwBusy}
        onClose={() => setPwTarget(null)}
        onSubmit={submitNewPassword}
      />
    </AppShell>
  );
}
