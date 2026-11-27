// lib/useClassSummaries.js
"use client";
import { useEffect, useMemo, useState } from "react";
import { ref, get } from "firebase/database";
import { db } from "./firebase";
import { organizeAttendance, flattenRoster } from "./attendanceData";
import { mergeClassProfile } from "./classProfile";

// Loads class records, rosters and attendance for a list of class ids.
// Used by the HOD branch page and the TG class page. Legacy classes (where
// classId === crUid and only users/{uid} exists) still work.
export function useClassSummaries(classIds) {
  const key = useMemo(
    () => [...(classIds || [])].filter(Boolean).sort().join(","),
    [classIds],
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
          ids.map(async (classId) => {
            const [c, s, a] = await Promise.all([
              get(ref(db, `classes/${classId}`)),
              get(ref(db, `students/${classId}`)),
              get(ref(db, `attendance/${classId}`)),
            ]);

            let classDoc = c.exists() ? c.val() : null;
            let userProfile = null;

            // Legacy CR class: no complete classes/{uid} record yet. A partial
            // record (for example after editing only the CR name) still needs
            // the users/{uid} profile as a fallback.
            if (!classDoc || !classDoc.crUid) {
              const u = await get(ref(db, `users/${classId}`)).catch(
                () => null,
              );
              if (u && u.exists()) userProfile = u.val();
            }
            if (!classDoc && !userProfile) return null;

            const profile = mergeClassProfile(
              classId,
              classDoc,
              userProfile,
            );
            const students = s.exists() ? flattenRoster(s.val()) : {};
            const { hist } = organizeAttendance(
              classId,
              a.exists() ? a.val() : {},
            );
            return {
              uid: classId,
              classId,
              classDoc,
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
