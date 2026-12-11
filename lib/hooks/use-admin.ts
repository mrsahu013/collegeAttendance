"use client";

/**
 * Admin dashboard data hook — SUPABASE VERSION.
 * Loads colleges, branches, classes, sections, students, users, activity.
 *
 * FIREBASE ROLLBACK NOTE: the Firestore collection/query hooks are in git
 * history before this migration; switch the imports back to
 * @/lib/firebase/client and @/lib/firebase/hooks to restore.
 */
import { useMemo } from "react";

import { useLiveTable, type LiveState } from "@/lib/supabase/hooks";
import type {
  ActivityItem,
  AttendanceDoc,
  Branch,
  ClassRoom,
  College,
  Section,
  UserProfile,
} from "@/lib/types";
// ./mappers is the compatibility re-export of @/lib/supabase/mappers; it keeps
// the legacy field names the page expects (see the note in that file).
import {
  mapActivity, mapAttendance, mapBranch, mapClass, mapCollege, mapSection, mapUser,
} from "./mappers";

// React hook `useColleges` (state/lifecycle logic).
export function useColleges(): LiveState<College[]> {
  const live = useLiveTable("colleges", mapCollege);
  const data = useMemo(
    () => [...(live.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [live.data],
  );
  return { data, loading: live.loading, error: live.error };
}

// React hook `useBranches` (state/lifecycle logic).
export function useBranches(): LiveState<Branch[]> {
  const live = useLiveTable("branches", mapBranch);
  const data = useMemo(
    () => [...(live.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [live.data],
  );
  return { data, loading: live.loading, error: live.error };
}

// React hook `useAllUsers` (state/lifecycle logic).
export function useAllUsers(): LiveState<UserProfile[]> {
  return useLiveTable("users", mapUser);
}

// React hook `useAllClasses` (state/lifecycle logic).
export function useAllClasses(): LiveState<ClassRoom[]> {
  return useLiveTable("classes", mapClass);
}

// React hook `useAllSections` (state/lifecycle logic).
export function useAllSections(): LiveState<Section[]> {
  return useLiveTable("sections", mapSection);
}

// React hook `useActivityLogs` (state/lifecycle logic).
export function useActivityLogs(count = 120): LiveState<ActivityItem[]> {
  const live = useLiveTable("activity_logs", mapActivity);
  const data = useMemo(
    () => [...(live.data ?? [])]
      .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))
      .slice(0, count),
    [live.data, count],
  );
  return { data, loading: live.loading, error: live.error };
}

// React hook `useAllAttendance` (state/lifecycle logic).
export function useAllAttendance(count = 400): LiveState<AttendanceDoc[]> {
  const live = useLiveTable("attendance", mapAttendance);
  const data = useMemo(
    () => [...(live.data ?? [])]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, count),
    [live.data, count],
  );
  return { data, loading: live.loading, error: live.error };
}

export type AdminData = {
  colleges: College[];
  branches: Branch[];
  classes: ClassRoom[];
  sections: Section[];
  users: UserProfile[];
  activity: ActivityItem[];
  attendance: AttendanceDoc[];
  loading: boolean;
  error: string | null;
};
