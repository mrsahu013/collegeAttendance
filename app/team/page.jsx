// app/team/page.jsx
// TG workspace: the classes assigned to this Teacher Guardian.
"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "@/lib/firebase";
import { getLocalDate } from "@/lib/dateUtils";
import { apiFetch } from "@/lib/apiClient";
import {
  useCRDashboard,
  useToast,
  authLoadingScreen,
} from "@/lib/useCRDashboard";
import { useClassSummaries } from "@/lib/useClassSummaries";
import AppShell from "../components/AppShell";
import ClassCard from "../components/ClassCard";
import CreateCRForm from "../components/CreateCRForm";
import PasswordResetDialog from "../components/PasswordResetDialog";

const smallBtn =
  "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50";

function StatCard({ label, value, tone = "cyan" }) {
  const colors = {
    cyan: "text-cyan-400",
    emerald: "text-emerald-400",
    amber: "text-amber-400",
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

export default function TeamPage() {
  const { user, loadingAuth, role, staff } = useCRDashboard();
  const { toast, showToast } = useToast();

  const [classIds, setClassIds] = useState([]);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [indexError, setIndexError] = useState("");
  const [search, setSearch] = useState("");
  const [pwTarget, setPwTarget] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [deletingUid, setDeletingUid] = useState("");

  const {
    rows,
    loading: loadingClasses,
    error: classError,
    reload: reloadClasses,
  } = useClassSummaries(classIds);

  const loadIndex = useCallback(async () => {
    if (!user?.uid) {
      setLoadingIndex(false);
      return;
    }
    setLoadingIndex(true);
    setIndexError("");
    try {
      const snap = await get(ref(db, `tgClasses/${user.uid}`));
      setClassIds(snap.exists() ? Object.keys(snap.val() || {}) : []);
    } catch (err) {
      console.error(err);
      setIndexError(err?.message || "Could not load your classes.");
    } finally {
      setLoadingIndex(false);
    }
  }, [user]);

  useEffect(() => {
    // Load once after mount without a synchronous cascade in the effect.
    Promise.resolve().then(loadIndex);
  }, [loadIndex]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(({ profile, uid }) =>
      [
        profile.crName,
        profile.crRollNumber,
        profile.section,
        profile.username,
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
  const error = indexError || classError;

  const refreshAll = useCallback(async () => {
    await loadIndex();
    reloadClasses();
  }, [loadIndex, reloadClasses]);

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

  const deleteClass = async (uid, profile) => {
    if (
      !confirm(
        `Delete the account and all data for ${profile.crName}?\n\nThis removes their students, attendance and login. This cannot be undone.`,
      )
    )
      return;
    setDeletingUid(uid);
    try {
      await apiFetch("/api/accounts", { method: "DELETE", body: { uid } });
      showToast("Class deleted.");
      await refreshAll();
    } catch (err) {
      showToast(err?.message || "Could not delete the class.", "error");
    } finally {
      setDeletingUid("");
    }
  };

  if (loadingAuth) return authLoadingScreen;
  if (!user || role !== "tg" || !staff) return null;

  return (
    <AppShell
      title="My classes"
      subtitle={`${staff.collegeName || "—"} · ${staff.branch || "—"}`}
      toast={toast}
    >
      <section className="grid grid-cols-3 gap-3">
        <StatCard label="Classes" value={rows.length} />
        <StatCard label="Students" value={totalStudents} tone="emerald" />
        <StatCard
          label="Marked today"
          value={`${markedToday} / ${rows.length}`}
          tone="amber"
        />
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

      <CreateCRForm
        allowTgPick={false}
        onCreated={refreshAll}
        showToast={showToast}
        title="Add a class"
        note="It is linked to you automatically."
      />

      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <input
            type="search"
            placeholder="Search your classes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:max-w-md bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="button"
            onClick={refreshAll}
            disabled={loadingClasses || loadingIndex}
            className={`${smallBtn} self-start bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
          >
            {loadingClasses || loadingIndex ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {(loadingClasses || loadingIndex) && rows.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-10">
            Loading your classes...
          </p>
        ) : filteredRows.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-slate-300">
              {rows.length === 0 ? "No classes yet" : "No matching classes"}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {rows.length === 0
                ? "Create a CR above. A class created earlier appears here after the HOD assigns it to you."
                : "Try a different search."}
            </p>
          </div>
        ) : (
          filteredRows.map((row) => (
            <ClassCard
              key={row.uid}
              row={row}
              onReset={(uid, profile) => openReset(uid, profile.crName)}
              onDelete={deleteClass}
              deleting={deletingUid === row.uid}
            />
          ))
        )}
      </section>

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
