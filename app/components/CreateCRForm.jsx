// app/components/CreateCRForm.jsx
// Shared "create a CR account" form for the HOD branch page and the TG team page.
"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/apiClient";
import { MAX_SEMESTER } from "@/lib/config";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";

const EMPTY = {
  crName: "",
  crRollNumber: "",
  section: "",
  username: "",
  password: "",
  semester: "1",
  tgUid: "",
};

const semesters = Array.from({ length: MAX_SEMESTER }, (_, i) => i + 1);

export default function CreateCRForm({
  teachers = [],
  allowTgPick = true,
  dept = null,
  onCreated,
  showToast,
  title = "Add a class",
  note = "",
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const crName = form.crName.trim();
    const crRollNumber = form.crRollNumber.trim();
    const section = form.section.trim();
    if (!crName || !crRollNumber || !section) {
      showToast("CR name, roll number and section are required.", "error");
      return;
    }

    setSaving(true);
    try {
      const body = {
        role: "cr",
        name: crName,
        crName,
        crRollNumber,
        section,
        semester: Number(form.semester) || 1,
        username: form.username.trim().toLowerCase(),
        password: form.password,
      };
      if (allowTgPick && form.tgUid) body.tgUid = form.tgUid;
      if (dept?.deptKey) {
        body.deptKey = dept.deptKey;
        body.collegeName = dept.collegeName || "";
        body.branch = dept.branch || "";
      }

      const result = await apiFetch("/api/accounts", { body });
      showToast(`CR account created: @${result.username}`);
      setForm(EMPTY);
      setOpen(false);
      await onCreated?.();
    } catch (err) {
      showToast(err?.message || "Could not create the CR account.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-slate-200">
            {title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            The CR signs in with the username you set here.
            {note ? ` ${note}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-cyan-500 hover:text-slate-950 transition-colors"
        >
          {open ? "Close form" : "+ New CR"}
        </button>
      </div>

      {open && (
        <form
          onSubmit={submit}
          className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              CR name
            </span>
            <input
              type="text"
              value={form.crName}
              onChange={set("crName")}
              placeholder="Full name"
              maxLength={100}
              required
              className={field}
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              CR roll number
            </span>
            <input
              type="text"
              value={form.crRollNumber}
              onChange={set("crRollNumber")}
              placeholder="e.g. 23CS001"
              maxLength={30}
              required
              className={field}
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Section
            </span>
            <input
              type="text"
              value={form.section}
              onChange={set("section")}
              placeholder="e.g. A"
              maxLength={30}
              required
              className={field}
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Default semester
            </span>
            <select
              value={form.semester}
              onChange={set("semester")}
              className={field}
            >
              {semesters.map((n) => (
                <option key={n} value={n}>
                  Semester {n}
                </option>
              ))}
            </select>
          </label>

          {allowTgPick && (
            <label className="block sm:col-span-2">
              <span className="block text-[11px] font-semibold text-slate-400 mb-1">
                Teacher Guardian (optional)
              </span>
              <select
                value={form.tgUid}
                onChange={set("tgUid")}
                className={field}
              >
                <option value="">Unassigned</option>
                {teachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    {t.name} (@{t.username})
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Username
            </span>
            <input
              type="text"
              value={form.username}
              onChange={set("username")}
              placeholder="3-30 letters, numbers, . _ -"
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
              placeholder="At least 6 characters"
              autoComplete="new-password"
              minLength={6}
              maxLength={128}
              required
              className={field}
            />
          </label>

          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              The username cannot be changed later. Keep a record of it.
            </p>
            <div className="flex gap-2">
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
                {saving ? "Creating..." : "Create CR account"}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
