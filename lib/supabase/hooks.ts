/**
 * Realtime hooks that replace lib/firebase/hooks.ts (useLiveQuery/useLiveDoc).
 *
 * FIREBASE ROLLBACK NOTE:
 *   These are the only places that subscribe to realtime changes. To roll back,
 *   switch hook imports in lib/hooks/* back to @/lib/firebase/hooks.
 *
 * Supabase realtime = postgres_changes on a table + a refetch on any event.
 */
"use client";

import * as React from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase/client";

export interface LiveState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/** Subscribe to one table with an optional equality filter and a row mapper. */
export function useLiveTable<T>(
  table: string,
  mapper: (row: Record<string, unknown>) => T,
  filter?: { column: string; value: string | number },
  deps: React.DependencyList = [],
): LiveState<T[]> {
  const [data, setData] = React.useState<T[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const load = async () => {
      let q = supabase.from(table).select("*");
      if (filter) q = q.eq(filter.column, filter.value);
      const { data: rows, error: err } = await q;
      if (cancelled) return;
      if (err) {
        setError(err.message);
        setData([]);
      } else {
        setData((rows ?? []).map((row) => mapper(row as Record<string, unknown>)));
      }
      setLoading(false);
    };
    void load();

    const channelFilter = filter ? `${filter.column}=eq.${filter.value}` : undefined;
    const channel = supabase
      .channel(`live:${table}:${filter?.column ?? "all"}:${filter?.value ?? ""}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, ...(channelFilter ? { filter: channelFilter } : {}) },
        (_payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (!cancelled) void load();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, filter?.column, filter?.value, ...deps]);

  return { data, loading, error };
}

/** Subscribe to a single row by primary key. */
export function useLiveRow<T>(
  table: string,
  id: string | null | undefined,
  mapper: (row: Record<string, unknown>) => T,
): LiveState<T | null> {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(Boolean(id));
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!id) {
      setData(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    const load = async () => {
      const { data: row, error: err } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
      if (cancelled) return;
      if (err) {
        setError(err.message);
        setData(null);
      } else {
        setData(row ? mapper(row as Record<string, unknown>) : null);
      }
      setLoading(false);
    };
    void load();

    const channel = supabase
      .channel(`row:${table}:${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `id=eq.${id}` },
        () => { if (!cancelled) void load(); },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, id]);

  return { data, loading, error };
}
