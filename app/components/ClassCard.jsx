// app/components/ClassCard.jsx
"use client";
import Link from "next/link";
import { formatDate, getLocalDate } from "@/lib/dateUtils";

const btn =
  "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50";

export default function ClassCard({
  row,
  teachers = null,
  onAssign,
  onReset,
  onDelete,
  onCreateCR,
  assigning = false,
  deleting = false,
}) {
  const { uid, profile, studentCount, history } = row;
  const today = getLocalDate();
  const semesters = Object.values(history || {});
  const markedToday = semesters.some((sem) => sem && sem[today]);
  const lastDate = semesters
    .flatMap((sem) => Object.keys(sem || {}))
    .sort()
    .pop();

  return (
    <div className="border border-slate-800 bg-slate-950/60 rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/class/${uid}`}
            className="text-sm font-bold text-cyan-400 hover:underline break-words"
          >
            {profile.name}
          </Link>
          <p className="text-xs text-slate-400 mt-0.5 break-words">
            Section {profile.section || "—"} &middot; {profile.collegeName} (
            {profile.branch})
          </p>
          {profile.hasCr ? (
            <p className="text-[11px] text-slate-500 mt-0.5 break-words">
              CR: {profile.crName || "—"} &middot; Roll{" "}
              {profile.crRollNumber || "—"}
              {profile.crUsername ? ` · @${profile.crUsername}` : ""}
            </p>
          ) : (
            <p className="text-[11px] text-amber-400/90 mt-0.5">
              No CR account yet — your TG will create it.
            </p>
          )}
          <p className="text-[11px] text-slate-500 mt-0.5">
            TG: {profile.tgName || "Unassigned"}
            {profile.userId ? ` · ID ${profile.userId}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="bg-slate-800 text-slate-300 border border-slate-700 px-2.5 py-0.5 rounded-full font-semibold">
            {studentCount} student{studentCount === 1 ? "" : "s"}
          </span>
          {markedToday ? (
            <span className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-semibold">
              ✓ Marked today
            </span>
          ) : (
            <span className="bg-slate-800 text-slate-400 border border-slate-700 px-2.5 py-0.5 rounded-full font-semibold">
              Not marked today
            </span>
          )}
          {lastDate && (
            <span className="text-slate-500">last {formatDate(lastDate)}</span>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {teachers && onAssign && (
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            TG
            <select
              value={profile.tgUid || ""}
              onChange={(e) => onAssign(uid, e.target.value || null)}
              disabled={assigning}
              className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
            >
              <option value="">Unassigned</option>
              {teachers
                .filter((t) => t.role === "tg" && t.active !== false)
                .map((t) => (
                  <option key={t.uid} value={t.uid}>
                    {t.name}
                  </option>
                ))}
            </select>
          </label>
        )}

        <Link
          href={`/class/${uid}`}
          className={`${btn} bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500 hover:text-slate-950`}
        >
          Open class
        </Link>

        {!profile.hasCr && onCreateCR && (
          <button
            type="button"
            onClick={() => onCreateCR(profile)}
            className={`${btn} bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500 hover:text-slate-950`}
          >
            Create CR
          </button>
        )}

        {profile.hasCr && onReset && (
          <button
            type="button"
            onClick={() => onReset(profile.crUid, profile)}
            className={`${btn} bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700`}
          >
            Reset CR password
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(uid, profile)}
            disabled={deleting}
            className={`${btn} bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white`}
          >
            {deleting ? "Deleting..." : "Delete class"}
          </button>
        )}
      </div>
    </div>
  );
}
