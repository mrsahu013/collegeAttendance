"use client";


/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-offline-attendance.ts
 */
import * as React from "react";

import { apiFetch } from "@/lib/api-client";
import type { AttendanceStatus } from "@/lib/types";

const STORAGE_KEY = "college_attendance_offline_marks";

export interface QueuedMarks {
  sectionId: string;
  date: string;
  periodId: string;
  changes: Record<string, AttendanceStatus>;
  queuedAt: string;
}

// Helper function `readQueue`.
function readQueue(): QueuedMarks[] {
  if (typeof window === "undefined") return [];
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value ? (JSON.parse(value) as QueuedMarks[]) : [];
  } catch {
    return [];
  }
}

// Helper function `writeQueue`.
function writeQueue(items: QueuedMarks[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

/** Queues CR marks locally when the network is down and syncs them on reconnect. */
export function useOfflineAttendance() {
  const [count, setCount] = React.useState(0);

  const flush = React.useCallback(async () => {
    if (typeof window === "undefined" || !navigator.onLine) return 0;
    const queued = readQueue();
    if (!queued.length) return 0;

    const remaining: QueuedMarks[] = [];
    let synced = 0;
    for (const mark of queued) {
      try {
        await apiFetch("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            sectionId: mark.sectionId,
            date: mark.date,
            periodId: mark.periodId,
            queuedAt: mark.queuedAt,
            changes: mark.changes,
          }),
        });
        synced += 1;
      } catch {
        remaining.push(mark);
      }
    }
    writeQueue(remaining);
    setCount(remaining.length);
    return synced;
  }, []);

  const queue = React.useCallback(
    (mark: Omit<QueuedMarks, "queuedAt">) => {
      const items = readQueue();
      const match = items.find(
        (item) =>
          item.sectionId === mark.sectionId &&
          item.date === mark.date &&
          item.periodId === mark.periodId,
      );
      if (match) {
        match.changes = { ...match.changes, ...mark.changes };
        match.queuedAt = new Date().toISOString();
      } else {
        items.push({ ...mark, queuedAt: new Date().toISOString() });
      }
      writeQueue(items);
      setCount(items.length);
    },
    [],
  );

  React.useEffect(() => {
    // Read browser-only storage once on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCount(readQueue().length);
    const onOnline = () => {
      void flush().then((synced) => {
        if (synced > 0) {
          // Toast is shown by the page sync button; keep this hook UI-free.
          window.dispatchEvent(new CustomEvent("attendance-queue-synced", { detail: synced }));
        }
      });
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flush]);

  return { count, queue, flush };
}
