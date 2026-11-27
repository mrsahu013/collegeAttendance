// app/components/CreateClassForm.jsx
// HOD: create a class (branch + section) before any CR account exists.
"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/apiClient";
import { MAX_SEMESTER } from "@/lib/config";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";

const EMPTY = {
  name: "",
  section: "",
  semester: "1",
  tgUid: "",
};

const semesters = Array.from({ length: MAX_SEMESTER }, (_, i) => i + 1);

export default function CreateClassForm({
  teachers = [],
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
    const section = form.section.trim();
    if (!section) {
      showToast("Section is required.", "error");
      return;
    }

    setSaving(true);
    try {
      const body = {
        section,
        name: form.name.trim(),
        semester: Number(form.semester) || 1,
      };
      if (form.tgUid) body.tgUid = form.tgUid;

      const result = await apiFetch("/api/classes", { body });
      showToast(
        `Class created${result.classId ? ` (${result.classId})` : ""}. Add students next.`,
      );
      setForm(EMPTY);
      setOpen(false);
      await onCreated?.();
    } catch (err) {
      showToast(err?.message || "Could not create the class.", "error");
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
            A class is created before a CR. You can add students and assign a
            Teacher Guardian right away.
            {note ? ` ${note}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-cyan-500 hover:text-slate-950 transition-colors"
        >
          {open ? "Close form" : "+ New class"}
        </button>
      </div>

      {open && (
        <form
          onSubmit={submit}
          className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Class name (optional)
            </span>
            <input
              type="text"
              value={form.name}
              onChange={set("name")}
              placeholder="e.g. CSE 2nd Year A"
              maxLength={100}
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
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-400 mb-1">
              Teacher Guardian (optional)
            </span>
            <select value={form.tgUid} onChange={set("tgUid")} className={field}>
              <option value="">Assign later</option>
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  {t.name}
                  {t.username ? ` (@${t.username})` : ""}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              Students are added from the Students tab. The TG creates the CR
              after the class is ready.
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
                {saving ? "Creating..." : "Create class"}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
