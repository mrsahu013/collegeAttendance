// app/class/[classId]/page.jsx
// HOD / TG workspace for one class: report, attendance and student roster.
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ref,
  get,
  set,
  update,
  remove,
  push,
} from "firebase/database";
import { db } from "@/lib/firebase";
import {
  getLocalDate,
  shiftDate,
  formatDate,
  normalizeRoll,
} from "@/lib/dateUtils";
import {
  RETENTION_DAYS,
  MIN_ATTENDANCE_PERCENT,
  MAX_SEMESTER,
} from "@/lib/config";
import { byRoll } from "@/lib/sort";
import { canManageClass, deptKeyFor, displayLogin } from "@/lib/roles";
import { mergeClassProfile } from "@/lib/classProfile";
import {
  organizeAttendance,
  semesterRows,
  studentRowsForSemester,
  recordListForSemester,
  buildAttendanceFor,
  flattenRoster,
  hasLegacyRoster,
} from "@/lib/attendanceData";
import {
  useCRDashboard,
  useToast,
  authLoadingScreen,
} from "@/lib/useCRDashboard";
import AppShell from "../../components/AppShell";
import BulkStudentImport from "../../components/BulkStudentImport";

const card = "bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6";
const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";
const btn =
  "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors disabled:opacity-50";

const semesters = Array.from({ length: MAX_SEMESTER }, (_, i) => i + 1);

function Bar({ pct }) {
  return (
    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
      <div
        className={`h-full rounded-full ${
          pct < MIN_ATTENDANCE_PERCENT ? "bg-rose-500" : "bg-emerald-500"
        }`}
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}

const pctColor = (pct) =>
  pct < MIN_ATTENDANCE_PERCENT ? "text-rose-400" : "text-emerald-400";

function Stat({ label, value, tone = "text-cyan-400" }) {
  return (
    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
        {label}
      </p>
      <p className={`text-xl font-extrabold mt-0.5 ${tone}`}>{value}</p>
    </div>
  );
}

export default function ClassPage() {
  const params = useParams();
  const rawClassId = params?.classId;
  const classId = String(
    Array.isArray(rawClassId) ? rawClassId[0] || "" : rawClassId || "",
  );

  const { user, loadingAuth, role, staff } = useCRDashboard();
  const { toast, showToast } = useToast();

  const [profile, setProfile] = useState(null);
  const [students, setStudents] = useState({});
  const [historyTree, setHistoryTree] = useState({});
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState("report");
  const [semester, setSemester] = useState(1);
  const semInit = useRef("");

  // Report: edit basic details
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Attendance editor
  const [markedDate, setMarkedDate] = useState(getLocalDate());
  const [attendance, setAttendance] = useState({});
  const [studentSearch, setStudentSearch] = useState("");
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Students
  const [rosterSearch, setRosterSearch] = useState("");
  const [sName, setSName] = useState("");
  const [sRoll, setSRoll] = useState("");
  const [editingSid, setEditingSid] = useState(null);
  const [savingStudent, setSavingStudent] = useState(false);
  const [clearingRoster, setClearingRoster] = useState(false);

  const loadData = useCallback(async () => {
    if (!classId) return;
    setLoadingData(true);
    setLoadError("");
    try {
      const [cSnap, sSnap, aSnap] = await Promise.all([
        get(ref(db, `classes/${classId}`)),
        get(ref(db, `students/${classId}`)),
        get(ref(db, `attendance/${classId}`)),
      ]);

      // New classes have a classes/{classId} record. Legacy classes are still
      // CR accounts, so fall back to users/{classId}. A partial class record
      // also needs the user profile until it has a crUid.
      let classDoc = cSnap.exists() ? cSnap.val() : null;
      let userProfile = null;
      if (!classDoc || !classDoc.crUid) {
        const uSnap = await get(ref(db, `users/${classId}`)).catch(
          () => null,
        );
        if (uSnap && uSnap.exists()) userProfile = uSnap.val();
      }
      if (!classDoc && !userProfile) {
        setProfile(null);
        setLoadError("This class no longer exists.");
        return;
      }

      const p = mergeClassProfile(classId, classDoc, userProfile);
      setProfile(p);

      const rawStudents = sSnap.exists() ? sSnap.val() : {};
      const roster = flattenRoster(rawStudents);
      setStudents(roster);
      // Normalise a legacy semester-nested roster once, so edits stay consistent.
      if (hasLegacyRoster(rawStudents)) {
        set(ref(db, `students/${classId}`), roster).catch((err) =>
          console.error("Could not flatten the roster", err),
        );
      }

      const { hist } = organizeAttendance(
        classId,
        aSnap.exists() ? aSnap.val() : {},
      );
      setHistoryTree(hist);

      if (semInit.current !== classId) {
        const sem = Number(p.semester);
        setSemester(sem >= 1 && sem <= MAX_SEMESTER ? sem : 1);
        semInit.current = classId;
      }
    } catch (err) {
      console.error(err);
      setLoadError(
        err?.code === "PERMISSION_DENIED"
          ? "You do not have access to this class."
          : err?.message || "Could not load this class.",
      );
    } finally {
      setLoadingData(false);
    }
  }, [classId]);

  useEffect(() => {
    if (!loadingAuth && user) {
      // Defer the call so the loading state is not set synchronously.
      Promise.resolve().then(loadData);
    }
  }, [loadData, loadingAuth, user]);

  const mergedProfile = useMemo(() => {
    if (!profile) return null;
    return {
      ...profile,
      uid: classId,
      deptKey:
        profile.deptKey || deptKeyFor(profile.collegeName, profile.branch),
    };
  }, [profile, classId]);

  const access = useMemo(
    () =>
      canManageClass({
        role,
        staff,
        user,
        profile: mergedProfile,
      }),
    [role, staff, user, mergedProfile],
  );

  const today = getLocalDate();
  const oldest = shiftDate(today, -(RETENTION_DAYS - 1));

  const sortedStudents = useMemo(
    () => Object.entries(students).sort(byRoll),
    [students],
  );

  const semHistory = historyTree[semester] || {};
  const submitted = semHistory[markedDate] || null;

  useEffect(() => {
    let cancelled = false;
    // Keep the editor in sync after the save/roster state has settled.
    Promise.resolve().then(() => {
      if (!cancelled) {
        setAttendance(buildAttendanceFor(students, semHistory[markedDate]));
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, semester, markedDate, historyTree]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      ([, s]) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.rollNumber || "").toLowerCase().includes(q),
    );
  }, [sortedStudents, studentSearch]);

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      ([, s]) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.rollNumber || "").toLowerCase().includes(q),
    );
  }, [sortedStudents, rosterSearch]);

  const presentCount = sortedStudents.filter(([id]) => attendance[id]).length;
  const totalPresent = sortedStudents.length;

  const semesterReport = useMemo(() => semesterRows(historyTree), [historyTree]);
  const overall = useMemo(() => {
    const present = semesterReport.reduce((a, r) => a + r.present, 0);
    const total = semesterReport.reduce((a, r) => a + r.total, 0);
    return {
      records: semesterReport.reduce((a, r) => a + r.records, 0),
      present,
      total,
      pct: total ? Math.round((present / total) * 100) : null,
    };
  }, [semesterReport]);

  const studentStats = useMemo(
    () => studentRowsForSemester(students, historyTree, semester),
    [students, historyTree, semester],
  );

  const records = useMemo(
    () => recordListForSemester(historyTree, semester),
    [historyTree, semester],
  );

  // ---------- Report: profile edit ----------
  const startEditProfile = () => {
    setProfileForm({
      name: profile?.name || "",
      section: profile?.section || "",
      crName: profile?.crName || "",
      crRollNumber: profile?.crRollNumber || "",
      semester: Number(profile?.semester) || 1,
    });
    setEditingProfile(true);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    const section = String(profileForm.section || "").trim();
    const name = String(profileForm.name || "").trim();
    const sem = Number(profileForm.semester);
    if (!section) {
      showToast("Section is required.", "error");
      return;
    }
    if (!(sem >= 1 && sem <= MAX_SEMESTER)) {
      showToast(`Semester must be between 1 and ${MAX_SEMESTER}.`, "error");
      return;
    }

    const hasCr = !!profile?.hasCr;
    let crName = "";
    let crRollNumber = "";
    if (hasCr) {
      crName = String(profileForm.crName || "").trim();
      crRollNumber = String(profileForm.crRollNumber || "").trim();
      if (!crName || !crRollNumber) {
        showToast("CR name and roll number are required.", "error");
        return;
      }
    }

    const finalName = name || `Section ${section}`;
    setSavingProfile(true);
    try {
      const updates = {};

      if (profile.legacy) {
        // Promote a legacy CR into a complete class record. Keeping every
        // field here means the class still works if users/{classId} is
        // detached or deleted later.
        updates[`classes/${classId}`] = {
          classId,
          name: finalName,
          section,
          semester: sem,
          deptKey: profile.deptKey || "",
          collegeName: profile.collegeName || "",
          branch: profile.branch || "",
          tgUid: profile.tgUid || null,
          tgName: profile.tgName || "Unassigned",
          crUid: profile.crUid || null,
          crName,
          crRollNumber,
          crUsername: profile.crUsername || "",
          crLoginEmail: profile.crLoginEmail || "",
          createdBy: profile.createdBy || null,
          createdAt: profile.createdAt || Date.now(),
          migratedFromUser: true,
        };
      } else {
        updates[`classes/${classId}/name`] = finalName;
        updates[`classes/${classId}/section`] = section;
        updates[`classes/${classId}/semester`] = sem;
        if (hasCr) {
          updates[`classes/${classId}/crName`] = crName;
          updates[`classes/${classId}/crRollNumber`] = crRollNumber;
        }
      }

      if (hasCr) {
        updates[`users/${profile.crUid}/crName`] = crName;
        updates[`users/${profile.crUid}/crRollNumber`] = crRollNumber;
        updates[`users/${profile.crUid}/section`] = section;
        updates[`users/${profile.crUid}/semester`] = sem;
      }
      await update(ref(db), updates);
      setProfile((prev) => ({
        ...prev,
        legacy: false,
        name: finalName,
        section,
        semester: sem,
        ...(hasCr ? { crName, crRollNumber } : {}),
      }));
      setEditingProfile(false);
      showToast("Class details updated.");
    } catch (err) {
      showToast(err?.message || "Could not update the class.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  // ---------- Attendance ----------
  const toggleAttendance = (id) =>
    setAttendance((prev) => ({ ...prev, [id]: !prev[id] }));

  const markAll = (present) => {
    const next = {};
    sortedStudents.forEach(([id]) => {
      next[id] = present;
    });
    setAttendance(next);
  };

  const saveAttendance = async () => {
    if (!sortedStudents.length) {
      showToast("Add students before marking attendance.", "error");
      return;
    }
    if (
      submitted &&
      !confirm(
        `Attendance for ${formatDate(markedDate)} is already saved. Overwrite it?`,
      )
    )
      return;

    const present = [];
    const absent = [];
    sortedStudents.forEach(([id, s]) => {
      const item = { roll: s.rollNumber, name: s.name };
      if (attendance[id]) present.push(item);
      else absent.push(item);
    });

    const record = {
      date: markedDate,
      semester,
      timestamp: Date.now(),
      present,
      absent,
      editedBy: user.uid,
    };

    setSavingAttendance(true);
    try {
      const updates = {
        [`attendance/${classId}/sem${semester}/${markedDate}`]: record,
      };
      // Legacy flat records are treated as Semester 1; remove the duplicate.
      if (semester === 1) updates[`attendance/${classId}/${markedDate}`] = null;
      await update(ref(db), updates);
      setHistoryTree((prev) => ({
        ...prev,
        [semester]: { ...(prev[semester] || {}), [markedDate]: record },
      }));
      showToast(
        `Saved ${formatDate(markedDate)}: ${present.length} present, ${absent.length} absent.`,
      );
    } catch (err) {
      showToast(err?.message || "Could not save attendance.", "error");
    } finally {
      setSavingAttendance(false);
    }
  };

  const deleteRecord = async (dateKey) => {
    if (
      !confirm(
        `Delete the attendance of Semester ${semester} for ${formatDate(dateKey)}? This cannot be undone.`,
      )
    )
      return;
    try {
      const updates = {
        [`attendance/${classId}/sem${semester}/${dateKey}`]: null,
      };
      if (semester === 1) updates[`attendance/${classId}/${dateKey}`] = null;
      await update(ref(db), updates);
      setHistoryTree((prev) => {
        const nextSem = { ...(prev[semester] || {}) };
        delete nextSem[dateKey];
        return { ...prev, [semester]: nextSem };
      });
      showToast("Attendance record deleted.");
    } catch (err) {
      showToast(err?.message || "Could not delete the record.", "error");
    }
  };

  // ---------- Students ----------
  const resetStudentForm = () => {
    setEditingSid(null);
    setSName("");
    setSRoll("");
  };

  const startEditStudent = (sid, s) => {
    setEditingSid(sid);
    setSName(s.name || "");
    setSRoll(s.rollNumber || "");
  };

  const saveStudent = async (e) => {
    e.preventDefault();
    const name = sName.trim();
    const roll = normalizeRoll(sRoll);
    if (!name || !roll) {
      showToast("Student name and roll number are required.", "error");
      return;
    }
    const duplicate = sortedStudents.find(
      ([sid, s]) =>
        normalizeRoll(s.rollNumber) === roll && sid !== editingSid,
    );
    if (duplicate) {
      showToast("That roll number already exists in this class.", "error");
      return;
    }

    setSavingStudent(true);
    try {
      if (editingSid) {
        await update(ref(db, `students/${classId}/${editingSid}`), {
          name,
          rollNumber: roll,
        });
        setStudents((prev) => ({
          ...prev,
          [editingSid]: { ...prev[editingSid], name, rollNumber: roll },
        }));
        showToast("Student updated.");
      } else {
        const newRef = push(ref(db, `students/${classId}`));
        const student = { name, rollNumber: roll };
        await set(newRef, student);
        setStudents((prev) => ({ ...prev, [newRef.key]: student }));
        showToast("Student added.");
      }
      resetStudentForm();
    } catch (err) {
      showToast(err?.message || "Could not save the student.", "error");
    } finally {
      setSavingStudent(false);
    }
  };

  const deleteStudent = async (sid, s) => {
    if (
      !confirm(
        `Remove ${s.name} (${s.rollNumber})? Past attendance records keep their roll number.`,
      )
    )
      return;
    try {
      await remove(ref(db, `students/${classId}/${sid}`));
      setStudents((prev) => {
        const next = { ...prev };
        delete next[sid];
        return next;
      });
      if (editingSid === sid) resetStudentForm();
      showToast("Student removed.");
    } catch (err) {
      showToast(err?.message || "Could not remove the student.", "error");
    }
  };

  const clearRoster = async () => {
    if (!sortedStudents.length) return;
    if (
      !confirm(
        `Remove all ${sortedStudents.length} students from this class? Past attendance records are not changed.`,
      )
    )
      return;
    setClearingRoster(true);
    try {
      await remove(ref(db, `students/${classId}`));
      setStudents({});
      resetStudentForm();
      showToast("Student roster cleared.");
    } catch (err) {
      showToast(err?.message || "Could not clear the roster.", "error");
    } finally {
      setClearingRoster(false);
    }
  };

  if (loadingAuth) return authLoadingScreen;
  if (!user) return null;
  // Only HOD and TG use the class workspace; everyone else is redirected by the provider.
  if (role !== "hod" && role !== "tg") return null;

  const backHref = role === "hod" ? "/branch" : "/team";

  if (loadingData && !profile) {
    return (
      <div className="flex-1 bg-slate-950 text-slate-100 flex items-center justify-center font-sans">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-slate-400 text-sm">Loading class...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <AppShell title="Class" toast={toast}>
        <div className={`${card} text-center`}>
          <p className="text-sm font-semibold text-slate-200">
            {loadError || "This class could not be loaded."}
          </p>
          <Link
            href={backHref}
            className="inline-block mt-4 bg-slate-800 border border-slate-700 text-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-700"
          >
            Back
          </Link>
        </div>
      </AppShell>
    );
  }

  if (!access) {
    return (
      <AppShell title="Class" toast={toast}>
        <div className={`${card} text-center`}>
          <p className="text-sm font-semibold text-slate-200">
            You do not manage this class.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Ask your HOD to assign the class to you.
          </p>
          <Link
            href={backHref}
            className="inline-block mt-4 bg-slate-800 border border-slate-700 text-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-700"
          >
            Back
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={profile.name || profile.crName || "Class"}
      subtitle={`${profile.collegeName || "—"} · ${profile.branch || "—"} · Sec ${
        profile.section || "—"
      }`}
      toast={toast}
    >
      {/* Class summary header */}
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-400">
              Section{" "}
              <span className="text-slate-200">{profile.section || "—"}</span>{" "}
              &middot; TG{" "}
              <span className="text-slate-200">{profile.tgName || "Unassigned"}</span>
              {profile.hasCr ? (
                <>
                  {" "}
                  &middot; CR{" "}
                  <span className="text-slate-200">
                    {profile.crName || "—"} ({profile.crRollNumber || "—"})
                  </span>
                </>
              ) : (
                <>
                  {" "}
                  &middot;{" "}
                  <span className="text-amber-400">No CR account yet</span>
                </>
              )}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 break-all">
              {profile.hasCr
                ? displayLogin({
                    username: profile.crUsername,
                    email: profile.crLoginEmail,
                  }) || "—"
                : "Your TG creates the CR account for this class."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                Semester
              </span>
              <select
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="bg-slate-950 text-cyan-300 text-sm font-semibold py-1 focus:outline-none"
              >
                {semesters.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={loadData}
              disabled={loadingData}
              className={`${btn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
            >
              {loadingData ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          <Stat label="Students" value={sortedStudents.length} />
          <Stat label="Records" value={overall.records} tone="text-purple-400" />
          <Stat
            label="Attendance"
            value={overall.pct === null ? "—" : `${overall.pct}%`}
            tone={
              overall.pct !== null && overall.pct < MIN_ATTENDANCE_PERCENT
                ? "text-rose-400"
                : "text-emerald-400"
            }
          />
          <Stat
            label="Marked today"
            value={
              Object.values(historyTree).some((s) => s?.[today]) ? "Yes" : "No"
            }
            tone={
              Object.values(historyTree).some((s) => s?.[today])
                ? "text-emerald-400"
                : "text-slate-400"
            }
          />
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: "report", label: "Report" },
          { id: "attendance", label: "Attendance" },
          { id: "students", label: `Students (${sortedStudents.length})` },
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

      {/* ---------------- Report ---------------- */}
      {tab === "report" && (
        <div className="space-y-5">
          <section className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-200">
                  Semester performance
                </h2>
                <p className="text-xs text-slate-500">
                  Tap a semester to see its students below.
                </p>
              </div>
              <button
                type="button"
                onClick={
                  editingProfile
                    ? () => setEditingProfile(false)
                    : startEditProfile
                }
                className={`${btn} bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500 hover:text-slate-950`}
              >
                {editingProfile ? "Cancel edit" : "Edit details"}
              </button>
            </div>

            {editingProfile && (
              <form
                onSubmit={saveProfile}
                className="mb-5 p-4 bg-slate-950/60 border border-amber-500/30 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <label className="block sm:col-span-2">
                  <span className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Class name
                  </span>
                  <input
                    type="text"
                    value={profileForm.name || ""}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="Defaults to Section X"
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
                    value={profileForm.section || ""}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, section: e.target.value }))
                    }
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
                    value={profileForm.semester || 1}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        semester: Number(e.target.value),
                      }))
                    }
                    className={field}
                  >
                    {semesters.map((n) => (
                      <option key={n} value={n}>
                        Semester {n}
                      </option>
                    ))}
                  </select>
                </label>
                {profile.hasCr ? (
                  <>
                    <label className="block sm:col-span-2">
                      <span className="block text-[11px] font-semibold text-slate-400 mb-1">
                        CR name
                      </span>
                      <input
                        type="text"
                        value={profileForm.crName || ""}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            crName: e.target.value,
                          }))
                        }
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
                        value={profileForm.crRollNumber || ""}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            crRollNumber: e.target.value,
                          }))
                        }
                        maxLength={30}
                        required
                        className={field}
                      />
                    </label>
                  </>
                ) : (
                  <p className="text-[11px] text-amber-400/90 sm:col-span-2 self-end">
                    No CR account exists for this class yet. Your assigned TG
                    creates it.
                  </p>
                )}
                <p className="text-[11px] text-slate-500 sm:col-span-2 self-end">
                  College, branch and Teacher Guardian are managed by the HOD.
                </p>
                <div className="sm:col-span-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className={`${btn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-amber-500 to-orange-600 hover:opacity-90 disabled:opacity-50"
                  >
                    {savingProfile ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            )}

            {semesterReport.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">
                No attendance saved yet. Use the Attendance tab to mark a day.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {semesterReport.map((row) => {
                  const selected = row.sem === semester;
                  return (
                    <button
                      key={row.sem}
                      type="button"
                      onClick={() => setSemester(row.sem)}
                      aria-pressed={selected}
                      className={`text-left rounded-2xl border p-4 transition-colors ${
                        selected
                          ? "bg-cyan-500/10 border-cyan-500/60"
                          : "bg-slate-950/60 border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-baseline justify-between mb-2">
                        <span className="font-semibold text-slate-100">
                          Semester {row.sem}
                        </span>
                        <span
                          className={`text-2xl font-extrabold ${pctColor(row.pct ?? 0)}`}
                        >
                          {row.pct === null ? "—" : `${row.pct}%`}
                        </span>
                      </div>
                      {row.pct !== null && <Bar pct={row.pct} />}
                      <p className="text-xs text-slate-400 mt-2">
                        {row.records} record{row.records === 1 ? "" : "s"} ·{" "}
                        {row.present}/{row.total} present
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {sortedStudents.length > 0 && (
            <section className={card}>
              <h2 className="text-base sm:text-lg font-semibold text-slate-200">
                Students in Semester {semester}
              </h2>
              <p className="text-xs text-slate-500 mb-3">
                Below {MIN_ATTENDANCE_PERCENT}% is shown in red.
              </p>
              <ul className="divide-y divide-slate-800/70 lg:max-h-[30rem] lg:overflow-y-auto">
                {studentStats.map((row) => (
                  <li key={row.id} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-100 truncate">
                          {row.name}
                        </p>
                        <p className="text-xs font-mono text-slate-400">
                          {row.roll}
                        </p>
                      </div>
                      {row.pct === null ? (
                        <span className="text-slate-600 text-sm">—</span>
                      ) : (
                        <div className="text-right shrink-0">
                          <p className={`text-sm font-bold ${pctColor(row.pct)}`}>
                            {row.pct}%
                          </p>
                          <p className="text-xs text-slate-500">
                            {row.present}/{row.total}
                          </p>
                        </div>
                      )}
                    </div>
                    {row.pct !== null && (
                      <div className="mt-2">
                        <Bar pct={row.pct} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {records.length > 0 && (
            <section className={card}>
              <h2 className="text-base sm:text-lg font-semibold text-slate-200 mb-3">
                Saved records, Semester {semester}
              </h2>
              <ul className="space-y-2 lg:max-h-80 lg:overflow-y-auto">
                {records.map(({ dateKey, rec }) => (
                  <li
                    key={dateKey}
                    className="flex items-center justify-between gap-3 border border-slate-800 bg-slate-950/50 rounded-xl px-3.5 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMarkedDate(dateKey);
                        setTab("attendance");
                      }}
                      className="min-w-0 text-left"
                    >
                      <p className="text-sm font-semibold text-slate-100">
                        {formatDate(dateKey)}
                      </p>
                      <p className="text-xs">
                        <span className="text-emerald-400">
                          {(rec.present || []).length} present
                        </span>
                        <span className="text-slate-600"> · </span>
                        <span className="text-rose-400">
                          {(rec.absent || []).length} absent
                        </span>
                      </p>
                    </button>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMarkedDate(dateKey);
                          setTab("attendance");
                        }}
                        className={`${btn} bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500 hover:text-slate-950`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRecord(dateKey)}
                        className={`${btn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* ---------------- Attendance ---------------- */}
      {tab === "attendance" && (
        <div className="space-y-5">
          <section className={card}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-200">
                  Mark attendance
                </h2>
                <p className="text-xs text-slate-400">
                  Semester {semester} &middot; {formatDate(markedDate)}
                  {submitted ? " · saved record" : " · new record"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={markedDate}
                  min={oldest}
                  max={today}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setMarkedDate(e.target.value);
                  }}
                  aria-label="Attendance date"
                  className="flex-1 sm:flex-none bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => markAll(presentCount !== totalPresent)}
                  className={`${btn} shrink-0 ${
                    presentCount === totalPresent
                      ? "bg-rose-500/10 text-rose-400 border-rose-500/40 hover:bg-rose-500 hover:text-white"
                      : "bg-emerald-500/10 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500 hover:text-white"
                  }`}
                >
                  {presentCount === totalPresent
                    ? "Mark all absent"
                    : "Mark all present"}
                </button>
              </div>
            </div>

            {submitted && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 mb-3">
                This date already has a saved record. Saving again overwrites
                it.
              </p>
            )}
            {!submitted && markedDate !== today && (
              <p className="text-xs text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 rounded-lg px-3 py-2 mb-3">
                You are marking a past date.
              </p>
            )}

            <input
              type="search"
              placeholder="Search by name or roll number"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className={`${field} mb-3`}
            />

            {sortedStudents.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">
                Add students in the Students tab first.
              </p>
            ) : filteredStudents.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">
                No student matches “{studentSearch}”.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 lg:max-h-[30rem] lg:overflow-y-auto lg:pr-1">
                {filteredStudents.map(([id, s]) => {
                  const checked = attendance[id] ?? true;
                  return (
                    <label
                      key={id}
                      className={`flex items-center gap-3 min-h-14 px-3.5 py-2.5 rounded-xl cursor-pointer border transition-colors select-none ${
                        checked
                          ? "bg-emerald-500/10 border-emerald-500/30"
                          : "bg-rose-500/10 border-rose-500/30"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAttendance(id)}
                        className="w-6 h-6 accent-emerald-500 shrink-0 cursor-pointer"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-100 truncate">
                          {s.name}
                        </span>
                        <span className="block text-xs font-mono text-slate-400">
                          {s.rollNumber}
                        </span>
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          checked ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {checked ? "Present" : "Absent"}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="sticky bottom-4 z-20 mt-4 flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 backdrop-blur p-3 shadow-xl">
              <p className="text-sm leading-tight pl-1">
                <span className="text-lg font-extrabold text-emerald-400">
                  {presentCount}
                </span>
                <span className="text-slate-400"> / {totalPresent} present</span>
              </p>
              <button
                type="button"
                onClick={saveAttendance}
                disabled={savingAttendance || !sortedStudents.length}
                className="ml-auto bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-5 sm:px-8 py-3 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {savingAttendance
                  ? "Saving..."
                  : submitted
                    ? "Update attendance"
                    : "Save attendance"}
              </button>
            </div>
          </section>

          {records.length > 0 && (
            <section className={card}>
              <h2 className="text-base sm:text-lg font-semibold text-slate-200 mb-3">
                Records in Semester {semester}
              </h2>
              <ul className="space-y-2 lg:max-h-80 lg:overflow-y-auto">
                {records.map(({ dateKey, rec }) => (
                  <li
                    key={dateKey}
                    className={`flex items-center justify-between gap-3 border rounded-xl px-3.5 py-3 ${
                      dateKey === markedDate
                        ? "border-cyan-500/50 bg-cyan-500/10"
                        : "border-slate-800 bg-slate-950/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setMarkedDate(dateKey)}
                      className="min-w-0 text-left"
                    >
                      <p className="text-sm font-semibold text-slate-100">
                        {formatDate(dateKey)}
                      </p>
                      <p className="text-xs">
                        <span className="text-emerald-400">
                          {(rec.present || []).length} present
                        </span>
                        <span className="text-slate-600"> · </span>
                        <span className="text-rose-400">
                          {(rec.absent || []).length} absent
                        </span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRecord(dateKey)}
                      className={`${btn} shrink-0 bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* ---------------- Students ---------------- */}
      {tab === "students" && (
        <div className="space-y-5">
          <section className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-200">
                  Student roster
                </h2>
                <p className="text-xs text-slate-500">
                  One shared list for Semesters 1-{MAX_SEMESTER}.
                </p>
              </div>
              {sortedStudents.length > 0 && (
                <button
                  type="button"
                  onClick={clearRoster}
                  disabled={clearingRoster}
                  className={`${btn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
                >
                  {clearingRoster ? "Removing..." : "Remove all"}
                </button>
              )}
            </div>

            <form
              onSubmit={saveStudent}
              className="grid grid-cols-1 sm:grid-cols-[1fr_11rem_auto_auto] gap-2.5"
            >
              <input
                type="text"
                placeholder="Student name"
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                maxLength={100}
                required
                className={field}
              />
              <input
                type="text"
                placeholder="Roll number"
                value={sRoll}
                onChange={(e) => setSRoll(e.target.value)}
                maxLength={30}
                required
                className={field}
              />
              <button
                type="submit"
                disabled={savingStudent}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90 disabled:opacity-50"
              >
                {savingStudent
                  ? "Saving..."
                  : editingSid
                    ? "Update"
                    : "Add"}
              </button>
              {editingSid && (
                <button
                  type="button"
                  onClick={resetStudentForm}
                  className={`${btn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
                >
                  Cancel
                </button>
              )}
            </form>
            <p className="text-[11px] text-slate-500 mt-2">
              Changing a roll number does not change attendance that was
              already saved.
            </p>
          </section>

          <BulkStudentImport
            classUid={classId}
            existingStudents={students}
            onImported={async (added) => {
              setStudents((prev) => ({ ...prev, ...added }));
            }}
            showToast={showToast}
          />

          <section className={card}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
              <h2 className="text-base sm:text-lg font-semibold text-slate-200">
                Enrolled students ({sortedStudents.length})
              </h2>
              <input
                type="search"
                placeholder="Search roster"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                className="w-full sm:max-w-xs bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {filteredRoster.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">
                {sortedStudents.length === 0
                  ? "No students yet. Add the first one above."
                  : "No student matches your search."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-800/70 lg:max-h-[30rem] lg:overflow-y-auto">
                {filteredRoster.map(([sid, s]) => (
                  <li
                    key={sid}
                    className={`flex items-center justify-between gap-3 py-3 ${
                      editingSid === sid ? "bg-amber-500/5" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100 truncate">
                        {s.name}
                      </p>
                      <p className="text-xs font-mono text-slate-400">
                        {s.rollNumber}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditStudent(sid, s)}
                        className={`${btn} bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500 hover:text-slate-950`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStudent(sid, s)}
                        className={`${btn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
