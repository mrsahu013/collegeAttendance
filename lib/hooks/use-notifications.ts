"use client";


/**
 * Developer note: React data hook (loads Firestore data + derived values).
 * File: lib/hooks/use-notifications.ts
 */
import { useMemo } from "react";
import { collection, limit, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveQuery } from "@/lib/firebase/hooks";
import type { SessionUser } from "@/lib/types";
import { timeAgo, toDate } from "@/lib/firebase/converters";

// React hook `useNotifications` (state/lifecycle logic).
export function useNotifications(user: SessionUser | null) {
  const q = useMemo(
    () =>
      user
        ? query(
            collection(db, "notifications"),
            where("userIds", "array-contains", user.uid),
            limit(30),
          )
        : null,
    [user],
  );

  return useLiveQuery(q, (snap) =>
    snap.docs
      .sort((a, b) => (toDate(b.data().createdAt)?.getTime() ?? 0) - (toDate(a.data().createdAt)?.getTime() ?? 0))
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ""),
          body: String(data.body ?? ""),
          at: timeAgo(data.createdAt),
          read: false,
          tone: (data.tone as "default" | "success" | "warning" | "danger") ?? "default",
        };
      }),
  );
}
