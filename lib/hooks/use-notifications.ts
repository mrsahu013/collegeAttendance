"use client";

/**
 * Developer note: React data hook — SUPABASE VERSION.
 * FIREBASE ROLLBACK NOTE: old version used Firestore array-contains query.
 */
import { supabase } from "@/lib/supabase/client";
import { useLiveTable } from "@/lib/supabase/hooks";
import type { SessionUser } from "@/lib/types";

export function useNotifications(user: SessionUser | null) {
  // Notifications store userIds inside payload jsonb; filter client-side.
  const live = useLiveTable("notifications", (row) => {
    const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, any>;
    const created = String(row.created_at ?? "");
    return {
      id: String(row.id ?? ""),
      title: String(payload.title ?? ""),
      body: String(payload.body ?? ""),
      at: created ? new Date(created).toLocaleString("en-IN") : "",
      read: false,
      tone: (payload.tone as "default" | "success" | "warning" | "danger") ?? "default",
      userIds: Array.isArray(payload.userIds) ? payload.userIds.map(String) : [],
    };
  });

  const data = (live.data ?? []).filter((n) => !user || n.userIds.includes(user.uid)).slice(0, 30);
  return { ...live, data };
}
