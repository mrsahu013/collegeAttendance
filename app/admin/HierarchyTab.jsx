// app/admin/HierarchyTab.jsx
// Admin view of the admin -> HOD -> TG -> CR hierarchy.
"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "@/lib/firebase";
import { apiFetch } from "@/lib/apiClient";
import { displayLogin } from "@/lib/roles";
import PasswordResetDialog from "../components/PasswordResetDialog";
import CreateCRForm from "../components/CreateCRForm";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";
const smallBtn =
  "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50";

function Stat({ label, value, tone = "text-cyan-400" }) {
  return (
    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
      <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
        {label}
      </p>
      <p className={`text-2xl font-extrabold mt-1 ${tone}`}>{value}</p>
    </div>
  );
}

export default function HierarchyTab({ showToast }) {
  const [staffMap, setStaffMap] = useState({});
  const [classIndex, setClassIndex] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyUid, setBusyUid] = useState("");
  const [force, setForce] = useState(false);
  const [backfilling, setBackfilling] = useState(false);

  const [form, setForm] = useState({
    name: "",
    collegeName: "",
    branch: "",
    username: "",
    password: "",
  });
  const [creating, setCreating] = useState(false);

  const [pwTarget, setPwTarget] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [staffSnap, classSnap] = await Promise.all([
        get(ref(db, "staff")),
        get(ref(db, "deptClasses")),
      ]);
      setStaffMap(staffSnap.exists() ? staffSnap.val() || {} : {});
      setClassIndex(classSnap.exists() ? classSnap.val() || {} : {});
    } catch (err) {
      console.error(err);
      setError(err?.message || "Could not load the hierarchy.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load once after mount without a synchronous cascade in the effect.
    Promise.resolve().then(load);
  }, [load]);

  const departments = useMemo(() => {
    const groups = {};
    Object.entries(staffMap).forEach(([uid, s]) => {
      if (!s || typeof s !== "object") return;
      const key = s.deptKey || "(no department)";
      if (!groups[key]) {
        groups[key] = {
          deptKey: key,
          collegeName: s.collegeName || "—",
          branch: s.branch || "—",
          hods: [],
          tgs: [],
        };
      }
      const record = { uid, ...s };
      if (s.role === "hod") groups[key].hods.push(record);
      else if (s.role === "tg") groups[key].tgs.push(record);
    });

    return Object.values(groups)
      .map((group) => ({
        ...group,
        hods: group.hods.sort((a, b) =>
          String(a.name).localeCompare(String(b.name)),
        ),
        tgs: group.tgs.sort((a, b) =>
          String(a.name).localeCompare(String(b.name)),
        ),
        classCount: Object.keys(classIndex[group.deptKey] || {}).length,
      }))
      .sort(
        (a, b) =>
          String(a.collegeName).localeCompare(String(b.collegeName)) ||
          String(a.branch).localeCompare(String(b.branch)),
      );
  }, [staffMap, classIndex]);

  const totals = useMemo(() => {
    let hods = 0;
    let tgs = 0;
    departments.forEach((d) => {
      hods += d.hods.length;
      tgs += d.tgs.length;
    });
    return { hods, tgs, classes: departments.reduce((a, d) => a + d.classCount, 0) };
  }, [departments]);

  const createHod = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const result = await apiFetch("/api/accounts", {
        body: {
          role: "hod",
          name: form.name.trim(),
          collegeName: form.collegeName.trim(),
          branch: form.branch.trim(),
          username: form.username.trim().toLowerCase(),
          password: form.password,
        },
      });
      showToast(`HOD account created: @${result.username}`);
      setForm({
        name: "",
        collegeName: "",
        branch: "",
        username: "",
        password: "",
      });
      await load();
    } catch (err) {
      showToast(err?.message || "Could not create the HOD.", "error");
    } finally {
      setCreating(false);
    }
  };

  const set = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const openReset = (record) => setPwTarget({ uid: record.uid, name: record.name });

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

  const toggleActive = async (record) => {
    const active = record.active === false;
    setBusyUid(record.uid);
    try {
      await apiFetch("/api/accounts", {
        method: "PATCH",
        body: { uid: record.uid, action: "active", active },
      });
      showToast(active ? "Account enabled." : "Account disabled.");
      await load();
    } catch (err) {
      showToast(err?.message || "Could not update the account.", "error");
    } finally {
      setBusyUid("");
    }
  };

  const deleteStaff = async (record) => {
    const label = record.role === "hod" ? "HOD" : "TG";
    if (
      !confirm(
        `Delete the ${label} account for ${record.name}?\n\nAccounts with classes or TGs must be cleared first.`,
      )
    )
      return;
    setBusyUid(record.uid);
    try {
      await apiFetch("/api/accounts", {
        method: "DELETE",
        body: { uid: record.uid },
      });
      showToast(`${label} account deleted.`);
      await load();
    } catch (err) {
      showToast(err?.message || "Could not delete the account.", "error");
    } finally {
      setBusyUid("");
    }
  };

  const rebuild = async () => {
    if (
      force &&
      !confirm(
        "Recompute every CR's department from its college and branch? This can move legacy classes into new departments.",
      )
    )
      return;
    setBackfilling(true);
    try {
      const result = await apiFetch("/api/admin/backfill", {
        body: { force },
      });
      showToast(
        `Scanned ${result.total} CRs, updated ${result.updated}${
          force ? " (forced)" : ""
        }.`,
      );
      await load();
    } catch (err) {
      showToast(err?.message || "Could not rebuild departments.", "error");
    } finally {
      setBackfilling(false);
    }
  };

  const StaffButtons = ({ record }) => {
    const active = record.active !== false;
    const busy = busyUid === record.uid;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => openReset(record)}
          className={`${smallBtn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
        >
          Reset password
        </button>
        <button
          type="button"
          onClick={() => toggleActive(record)}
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
          onClick={() => deleteStaff(record)}
          disabled={busy}
          className={`${smallBtn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
        >
          Delete
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Departments" value={departments.length} />
        <Stat label="HODs" value={totals.hods} tone="text-purple-400" />
        <Stat label="TGs" value={totals.tgs} tone="text-emerald-400" />
        <Stat label="Classes" value={totals.classes} tone="text-amber-400" />
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-rose-300 break-words">{error}</p>
          <button
            type="button"
            onClick={load}
            className={`${smallBtn} bg-rose-500/10 text-rose-300 border-rose-500/40 hover:bg-rose-500 hover:text-white`}
          >
            Try again
          </button>
        </div>
      )}

      <section className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-200">
              Create a HOD account
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              The HOD gets control of every class in one college + branch.
            </p>
          </div>
          <button
            type="button"
            onClick={rebuild}
            disabled={backfilling}
            className={`${smallBtn} bg-indigo-500/10 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500 hover:text-white`}
          >
            {backfilling ? "Rebuilding..." : "Rebuild departments"}
          </button>
        </div>

        <form onSubmit={createHod} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="HOD full name"
            value={form.name}
            onChange={set("name")}
            maxLength={80}
            required
            className={field}
          />
          <input
            type="text"
            placeholder="College name"
            value={form.collegeName}
            onChange={set("collegeName")}
            maxLength={100}
            required
            className={field}
          />
          <input
            type="text"
            placeholder="Branch / department"
            value={form.branch}
            onChange={set("branch")}
            maxLength={60}
            required
            className={field}
          />
          <input
            type="text"
            placeholder="Username"
            value={form.username}
            onChange={set("username")}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            minLength={3}
            maxLength={30}
            required
            className={`${field} font-mono`}
          />
          <input
            type="password"
            placeholder="Password (min 6)"
            value={form.password}
            onChange={set("password")}
            autoComplete="new-password"
            minLength={6}
            maxLength={128}
            required
            className={field}
          />
          <button
            type="submit"
            disabled={creating}
            className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create HOD"}
          </button>
        </form>

        <label className="mt-3 flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            className="w-4 h-4 accent-cyan-500"
          />
          Force recompute (also changes existing department keys)
        </label>
      </section>

      {loading ? (
        <p className="text-sm text-slate-500 text-center py-10">
          Loading hierarchy...
        </p>
      ) : departments.length === 0 ? (
        <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-slate-300">
            No HODs or TGs yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Create the first HOD with the form above.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {departments.map((dept) => (
            <section
              key={dept.deptKey}
              className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-100 break-words">
                    {dept.collegeName} · {dept.branch}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 break-all">
                    {dept.deptKey}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="bg-purple-500/10 text-purple-300 border border-purple-500/30 px-2.5 py-0.5 rounded-full font-semibold">
                    {dept.hods.length} HOD
                  </span>
                  <span className="bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-semibold">
                    {dept.tgs.length} TG
                  </span>
                  <span className="bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 px-2.5 py-0.5 rounded-full font-semibold">
                    {dept.classCount} class
                    {dept.classCount === 1 ? "" : "es"}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  HODs
                </h4>
                {dept.hods.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No HOD account in this department.
                  </p>
                ) : (
                  dept.hods.map((hod) => (
                    <div
                      key={hod.uid}
                      className="border border-slate-800 bg-slate-900 rounded-xl p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-100 break-words">
                            {hod.name}
                          </p>
                          <p className="text-xs font-mono text-cyan-400 break-all">
                            {displayLogin(hod)}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                            hod.active === false
                              ? "bg-rose-500/10 text-rose-300 border-rose-500/30"
                              : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                          }`}
                        >
                          {hod.active === false ? "Disabled" : "Active"}
                        </span>
                      </div>
                      <div className="mt-3">
                        <StaffButtons record={hod} />
                      </div>
                    </div>
                  ))
                )}

                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pt-2">
                  Teacher Guardians
                </h4>
                {dept.tgs.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No TGs in this department yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {dept.tgs.map((tg) => (
                      <div
                        key={tg.uid}
                        className="border border-slate-800 bg-slate-900 rounded-xl p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-100 break-words">
                              {tg.name}
                            </p>
                            <p className="text-xs font-mono text-cyan-400 break-all">
                              {displayLogin(tg)}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              tg.active === false
                                ? "bg-rose-500/10 text-rose-300 border-rose-500/30"
                                : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                            }`}
                          >
                            {tg.active === false ? "Disabled" : "Active"}
                          </span>
                        </div>
                        <div className="mt-3">
                          <StaffButtons record={tg} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {dept.deptKey !== "(no department)" && (
                <div className="mt-4">
                  <CreateCRForm
                    title="Add a class to this department"
                    note="The HOD can reassign it later."
                    teachers={dept.tgs.filter((t) => t.active !== false)}
                    dept={dept}
                    onCreated={load}
                    showToast={showToast}
                  />
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        TGs and CRs are normally created by their HOD / TG. Use “Rebuild
        departments” after changing college or branch names so legacy classes
        are indexed again.
      </p>

      <PasswordResetDialog
        open={!!pwTarget}
        targetName={pwTarget?.name}
        busy={pwBusy}
        onClose={() => setPwTarget(null)}
        onSubmit={submitNewPassword}
      />
    </div>
  );
}
