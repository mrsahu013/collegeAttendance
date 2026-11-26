// lib/attendanceData.js
// Shared attendance helpers: flatten the stored tree and compute report stats.
import { getLocalDate, shiftDate, normalizeRoll } from "./dateUtils";
import { RETENTION_DAYS, MAX_SEMESTER } from "./config";
import { byRoll } from "./sort";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

// One shared roster per class. Handles legacy sem-nested data too.
// Flat entries win over nested copies of the same student id.
export const flattenRoster = (raw) => {
  const merged = {};
  const seen = new Set();

  Object.entries(raw || {}).forEach(([id, student]) => {
    if (student && typeof student === "object" && student.name) {
      merged[id] = student;
      seen.add(id);
    }
  });

  Object.entries(raw || {}).forEach(([key, value]) => {
    if (!/^sem[1-8]$/.test(key) || !value || typeof value !== "object") return;
    Object.entries(value).forEach(([id, student]) => {
      if (student && student.name && !seen.has(id)) {
        merged[id] = student;
        seen.add(id);
      }
    });
  });

  return merged;
};

// True when the stored roster still uses the old semester-nested shape.
export const hasLegacyRoster = (raw) =>
  Object.keys(raw || {}).some((key) => /^sem[1-8]$/.test(key));

// Build { [semNum]: { dateKey: record } } and collect records older than retention.
export const organizeAttendance = (uid, rawAtt) => {
  const cutoff = shiftDate(getLocalDate(), -(RETENTION_DAYS - 1));
  const cleanup = {};
  const hist = {};

  const add = (semNum, dateKey, record, path) => {
    if (dateKey < cutoff) {
      cleanup[path] = null;
      return;
    }
    if (!hist[semNum]) hist[semNum] = {};
    hist[semNum][dateKey] = record;
  };

  Object.entries(rawAtt || {}).forEach(([key, val]) => {
    // Legacy flat record: attendance/<uid>/<YYYY-MM-DD> -> Semester 1
    if (DATE_KEY_RE.test(key)) {
      add(1, key, val, `attendance/${uid}/${key}`);
      return;
    }

    const m = /^sem(\d+)$/.exec(key);
    if (!m || !val || typeof val !== "object") return;

    const semNum = Math.min(Math.max(parseInt(m[1], 10) || 1, 1), MAX_SEMESTER);
    Object.entries(val).forEach(([dateKey, record]) => {
      add(semNum, dateKey, record, `attendance/${uid}/${key}/${dateKey}`);
    });
  });

  return { hist, cleanup };
};

// One row per semester that has saved records.
export const semesterRows = (historyTree) => {
  const rows = [];
  for (let s = 1; s <= MAX_SEMESTER; s += 1) {
    const sem = historyTree?.[s] || {};
    const dates = Object.keys(sem);
    if (!dates.length) continue;
    let present = 0;
    let total = 0;
    dates.forEach((dateKey) => {
      const rec = sem[dateKey] || {};
      const p = (rec.present || []).length;
      present += p;
      total += p + (rec.absent || []).length;
    });
    rows.push({
      sem: s,
      records: dates.length,
      present,
      total,
      pct: total > 0 ? Math.round((present / total) * 100) : null,
    });
  }
  return rows;
};

// Per-student attendance inside one semester.
export const studentRowsForSemester = (students, history, sem) => {
  const stats = {};
  const bump = (roll, isPresent) => {
    const k = normalizeRoll(roll);
    if (!stats[k]) stats[k] = { present: 0, total: 0 };
    stats[k].total += 1;
    if (isPresent) stats[k].present += 1;
  };

  Object.values(history?.[sem] || {}).forEach((rec) => {
    (rec.present || []).forEach((p) => bump(p.roll, true));
    (rec.absent || []).forEach((a) => bump(a.roll, false));
  });

  return Object.entries(students || {})
    .sort(byRoll)
    .map(([id, s]) => {
      const st = stats[normalizeRoll(s.rollNumber)];
      return {
        id,
        name: s.name,
        roll: s.rollNumber,
        present: st?.present || 0,
        total: st?.total || 0,
        pct:
          st && st.total > 0 ? Math.round((st.present / st.total) * 100) : null,
      };
    });
};

// Newest first.
export const recordListForSemester = (history, sem) =>
  Object.entries(history?.[sem] || {})
    .map(([dateKey, rec]) => ({ dateKey, rec }))
    .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1));

// Checkbox state for a date, based on the saved record's absent rolls.
export const buildAttendanceFor = (students, record) => {
  const result = {};
  const absentRolls = new Set(
    (record?.absent || []).map((a) => normalizeRoll(a.roll)),
  );
  Object.entries(students || {}).forEach(([id, s]) => {
    result[id] = !absentRolls.has(normalizeRoll(s.rollNumber));
  });
  return result;
};
