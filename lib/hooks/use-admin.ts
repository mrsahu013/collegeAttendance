"use client";



/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-admin.ts
 */
/**
 * Admin dashboard data hook.
 * Loads colleges, branches, classes, sections, students, users, activity.
 */
import { useMemo } from "react";
import {
  collection,
  limit,
  orderBy,
  query,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveQuery } from "@/lib/firebase/hooks";
import {
  mapActivity,
  mapAttendance,
  mapBranch,
  mapClass,
  mapCollege,
  mapSection,
  mapUser,
} from "./mappers";
import type {
  ActivityItem,
  AttendanceDoc,
  Branch,
  ClassRoom,
  College,
  Section,
  UserProfile,
} from "@/lib/types";

// React hook `useColleges` (state/lifecycle logic).
export function useColleges() {
  const q = useMemo(() => query(collection(db, "colleges"), orderBy("name")), []);
  return useLiveQuery(q, (snap) => snap.docs.map((d) => mapCollege(d.id, d.data())));
}

// React hook `useBranches` (state/lifecycle logic).
export function useBranches() {
  const q = useMemo(() => query(collection(db, "branches"), orderBy("name")), []);
  return useLiveQuery(q, (snap) => snap.docs.map((d) => mapBranch(d.id, d.data())));
}

// React hook `useAllUsers` (state/lifecycle logic).
export function useAllUsers() {
  const q = useMemo(() => collection(db, "users"), []);
  return useLiveQuery(q, (snap) => snap.docs.map((d) => mapUser(d.id, d.data())));
}

// React hook `useAllClasses` (state/lifecycle logic).
export function useAllClasses() {
  const q = useMemo(() => collection(db, "classes"), []);
  return useLiveQuery(q, (snap) => snap.docs.map((d) => mapClass(d.id, d.data())));
}

// React hook `useAllSections` (state/lifecycle logic).
export function useAllSections() {
  const q = useMemo(() => collection(db, "sections"), []);
  return useLiveQuery(q, (snap) => snap.docs.map((d) => mapSection(d.id, d.data())));
}

// React hook `useActivityLogs` (state/lifecycle logic).
export function useActivityLogs(count = 120) {
  const q = useMemo(
    () => query(collection(db, "activity_logs"), orderBy("createdAt", "desc"), limit(count)),
    [count],
  );
  return useLiveQuery(q, (snap) =>
    snap.docs.map((d) => mapActivity(d.id, d.data())),
  );
}

// React hook `useAllAttendance` (state/lifecycle logic).
export function useAllAttendance(count = 400) {
  const q = useMemo(
    () => query(collection(db, "attendance"), orderBy("date", "desc"), limit(count)),
    [count],
  );
  return useLiveQuery(q, (snap) =>
    snap.docs.map((d) => mapAttendance(d.id, d.data())),
  );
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
