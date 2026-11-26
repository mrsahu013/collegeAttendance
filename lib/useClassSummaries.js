// lib/useClassSummaries.js
"use client";
import { useEffect, useMemo, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "./firebase";
import { organizeAttendance, flattenRoster } from "./attendanceData";

// Loads profiles, rosters and attendance for a list of CR uids.
// Used by the HOD branch page and the TG class page.
export function useClassSummaries(uids) {
  const key = useMemo(
    () => [...(uids || [])].filter(Boolean).sort().join(","),
    [uids],
  );
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    const ids = key ? key.split(",") : [];

    // Let the effect commit before applying the initial loading state, so the
    // state update is not a synchronous cascading render.
    const load = async () => {
      await Promise.resolve();
      if (!alive) return;

      if (!ids.length) {
        setRows([]);
        setLoading(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const results = await Promise.allSettled(
          ids.map(async (uid) => {
            const [p, s, a] = await Promise.all([
              get(ref(db, `users/${uid}`)),
              get(ref(db, `students/${uid}`)),
              get(ref(db, `attendance/${uid}`)),
            ]);
            const profile = p.exists() ? p.val() : null;
            if (!profile) return null;
            const students = s.exists() ? flattenRoster(s.val()) : {};
            const { hist } = organizeAttendance(uid, a.exists() ? a.val() : {});
            return {
              uid,
              profile,
              students,
              history: hist,
              studentCount: Object.keys(students).length,
            };
          }),
        );
        if (!alive) return;
        setRows(
          results
            .filter((r) => r.status === "fulfilled" && r.value)
            .map((r) => r.value),
        );
      } catch (err) {
        if (!alive) return;
        console.error(err);
        setError(err.message || "Could not load classes.");
      } finally {
        if (alive) setLoading(false);
      }
    };

    load();

    return () => {
      alive = false;
    };
  }, [key, version]);

  return { rows, loading, error, reload: () => setVersion((v) => v + 1) };
}
