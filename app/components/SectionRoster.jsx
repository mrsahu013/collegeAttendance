// app/components/SectionRoster.jsx
// HOD view: pick a section, then add / edit / remove its students.
"use client";
import { useMemo, useState } from "react";
import { db } from "@/lib/firebase";
import { ref, set, push, update, remove } from "firebase/database";
import { normalizeRoll } from "@/lib/dateUtils";
import { byRoll } from "@/lib/sort";
import BulkStudentImport from "./BulkStudentImport";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";
const smallBtn =
  "px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50";

const sectionLabel = (profile) =>
  profile?.section ? `Section ${profile.section}` : "Section —";

export default function SectionRoster({ rows = [], loading, showToast, onChanged }) {
  const [selectedUid, setSelectedUid] = useState("");
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [roll, setRoll] = useState("");
  const [editingSid, setEditingSid] = useState(null);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  const sections = useMemo(
    () =>
      [...rows].sort(
        (a, b) =>
          String(a.profile?.section || "").localeCompare(
            String(b.profile?.section || ""),
            undefined,
            { numeric: true },
          ) ||
          String(a.profile?.crName || "").localeCompare(
            String(b.profile?.crName || ""),
          ),
      ),
    [rows],
  );

  const activeUid = selectedUid || sections[0]?.uid || "";
  const active = sections.find((row) => row.uid === activeUid) || null;
  const students = useMemo(() => active?.students || {}, [active]);

  const roster = useMemo(() => Object.entries(students).sort(byRoll), [students]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      ([, s]) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.rollNumber || "").toLowerCase().includes(q),
    );
  }, [roster, search]);

  const resetForm = () => {
    setEditingSid(null);
    setName("");
    setRoll("");
  };

  const selectSection = (event) => {
    setSelectedUid(event.target.value);
    setSearch("");
    resetForm();
  };

  const saveStudent = async (event) => {
    event.preventDefault();
    if (!active) return;

    const cleanName = name.trim();
    const cleanRoll = normalizeRoll(roll);
    if (!cleanName || !cleanRoll) {
      showToast?.("Student name and roll number are required.", "error");
      return;
    }

    const duplicate = roster.find(
      ([sid, s]) => normalizeRoll(s.rollNumber) === cleanRoll && sid !== editingSid,
    );
    if (duplicate) {
      showToast?.("That roll number is already in this section.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editingSid) {
        await update(ref(db, `students/${active.uid}/${editingSid}`), {
          name: cleanName,
          rollNumber: cleanRoll,
        });
        showToast?.("Student updated.");
      } else {
        const studentRef = push(ref(db, `students/${active.uid}`));
        await set(studentRef, { name: cleanName, rollNumber: cleanRoll });
        showToast?.("Student added.");
      }
      resetForm();
      await onChanged?.();
    } catch (err) {
      showToast?.(err?.message || "Could not save the student.", "error");
    } finally {
      setSaving(false);
    }
  };

  const editStudent = (sid, student) => {
    setEditingSid(sid);
    setName(student.name || "");
    setRoll(student.rollNumber || "");
  };

  const deleteStudent = async (sid, student) => {
    if (!active) return;
    if (
      !confirm(
        `Remove ${student.name} (${student.rollNumber}) from ${sectionLabel(active.profile)}? Past attendance records keep their roll number.`,
      )
    )
      return;

    try {
      await remove(ref(db, `students/${active.uid}/${sid}`));
      if (editingSid === sid) resetForm();
      showToast?.("Student removed.");
      await onChanged?.();
    } catch (err) {
      showToast?.(err?.message || "Could not remove the student.", "error");
    }
  };

  const clearRoster = async () => {
    if (!active || roster.length === 0) return;
    if (
      !confirm(
        `Remove all ${roster.length} students from ${sectionLabel(active.profile)}? Past attendance records are not changed.`,
      )
    )
      return;

    setClearing(true);
    try {
      await remove(ref(db, `students/${active.uid}`));
      resetForm();
      showToast?.("Section roster cleared.");
      await onChanged?.();
    } catch (err) {
      showToast?.(err?.message || "Could not clear the roster.", "error");
    } finally {
      setClearing(false);
    }
  };

  if (loading && sections.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center py-10">
        Loading sections...
      </p>
    );
  }

  if (sections.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
        <p className="text-sm font-semibold text-slate-300">No sections yet</p>
        <p className="text-xs text-slate-500 mt-1">
          Create a CR account first; each CR has one section.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block min-w-0 flex-1 sm:max-w-md">
            <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
              Section
            </span>
            <select
              value={activeUid}
              onChange={selectSection}
              className={field}
            >
              {sections.map((row) => (
                <option key={row.uid} value={row.uid}>
                  {sectionLabel(row.profile)} — {row.profile?.crName || "Class"} (
                  {row.profile?.crRollNumber || "no roll"})
                </option>
              ))}
            </select>
          </label>

          <div className="text-right">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Enrolled
            </p>
            <p className="text-2xl font-extrabold text-emerald-400">
              {roster.length}
            </p>
          </div>
        </div>

        {active && (
          <p className="text-xs text-slate-500 mt-2">
            {active.profile?.collegeName || "—"} &middot;{" "}
            {active.profile?.branch || "—"} &middot; TG:{" "}
            {active.profile?.tgName || "Unassigned"}
          </p>
        )}

        <form
          onSubmit={saveStudent}
          className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_12rem_auto] gap-2.5"
        >
          <input
            type="text"
            placeholder="Student name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
            className={field}
          />
          <input
            type="text"
            placeholder="Roll number"
            value={roll}
            onChange={(e) => setRoll(e.target.value)}
            maxLength={30}
            required
            className={field}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className={`${smallBtn} flex-1 ${
                editingSid
                  ? "bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500 hover:text-slate-950"
                  : "bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-transparent hover:opacity-90"
              }`}
            >
              {saving ? "Saving..." : editingSid ? "Update" : "Add"}
            </button>
            {editingSid && (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className={`${smallBtn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <BulkStudentImport
        classUid={activeUid}
        existingStudents={students}
        onImported={onChanged}
        showToast={showToast}
      />

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-200">
            {sectionLabel(active?.profile)} roster
          </h3>
          <button
            type="button"
            onClick={clearRoster}
            disabled={clearing || roster.length === 0}
            className={`${smallBtn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
          >
            {clearing ? "Clearing..." : "Remove all"}
          </button>
        </div>

        <input
          type="search"
          placeholder="Search by name or roll number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${field} mb-3`}
        />

        {roster.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            No students in this section yet.
          </p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            No student matches your search.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/70 border border-slate-800 rounded-xl max-h-[32rem] overflow-y-auto">
            {visible.map(([sid, student]) => (
              <li
                key={sid}
                className={`flex items-center justify-between gap-3 px-3.5 py-3 ${
                  editingSid === sid ? "bg-amber-500/10" : ""
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-100 truncate">
                    {student.name}
                  </p>
                  <p className="text-xs font-mono text-cyan-400">
                    {student.rollNumber}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => editStudent(sid, student)}
                    className={`${smallBtn} bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500 hover:text-slate-950`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteStudent(sid, student)}
                    className={`${smallBtn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
