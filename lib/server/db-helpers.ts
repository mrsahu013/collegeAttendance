/**
 * Developer note: Server-only Supabase helpers shared by lib/server/* modules.
 * File: lib/server/db-helpers.ts
 *
 * FIREBASE ROLLBACK NOTE:
 *   These helpers replace the Firestore `doc()/collection()/batch()` calls.
 *   When rolling back, restore the original adminDb()-based lib/server/*.ts
 *   files from git and delete this module.
 *
 * Supabase rows are snake_case (Postgres); the app-facing types stay camelCase.
 * `Row` is intentionally loose — the project has no generated Supabase types.
 */

import { supabaseAdmin } from "@/lib/supabase/server";

export type Row = Record<string, any>;

/** Fail loudly on a PostgREST/Auth error instead of silently returning null. */
export function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Read a single row by one column. Returns null when no row matches. */
export async function getRow(
  table: string,
  column: string,
  value: string | number,
): Promise<Row | null> {
  const { data, error } = await supabaseAdmin()
    .from(table)
    .select("*")
    .eq(column, value)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Row) ?? null;
}

/** Read many rows, optionally filtered by one equality column. */
export async function getRows(
  table: string,
  column?: string,
  value?: string | number,
  limit?: number,
): Promise<Row[]> {
  let query = supabaseAdmin().from(table).select("*");
  if (column && value !== undefined) query = query.eq(column, value);
  if (limit !== undefined) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data as Row[]) ?? [];
}

/** Insert a row and return it (id/uuid defaults are filled by Postgres). */
export async function insertRow(table: string, row: Row): Promise<Row> {
  const { data, error } = await supabaseAdmin().from(table).insert(row).select().single();
  if (error) throw new Error(error.message);
  return (data as Row) ?? row;
}

/** Upsert a row on a primary-key column (Firestore `set(..., {merge:true})`). */
export async function upsertRow(table: string, row: Row, onConflict = "id"): Promise<void> {
  const { error } = await supabaseAdmin().from(table).upsert(row, { onConflict });
  if (error) throw new Error(error.message);
}

/** Update rows matching one equality column. */
export async function updateRow(
  table: string,
  column: string,
  value: string | number,
  patch: Row,
): Promise<void> {
  const { error } = await supabaseAdmin().from(table).update(patch).eq(column, value);
  if (error) throw new Error(error.message);
}

/** Delete rows matching one equality column. */
export async function deleteRow(
  table: string,
  column: string,
  value: string | number,
): Promise<void> {
  const { error } = await supabaseAdmin().from(table).delete().eq(column, value);
  if (error) throw new Error(error.message);
}

/** Append a uid to a Postgres `text[]` column (Firestore `arrayUnion`). */
export async function appendToArray(
  table: string,
  idColumn: string,
  id: string,
  arrayColumn: string,
  value: string,
): Promise<void> {
  const row = await getRow(table, idColumn, id);
  const current: string[] = Array.isArray(row?.[arrayColumn]) ? row![arrayColumn] : [];
  if (current.includes(value)) return;
  await updateRow(table, idColumn, id, { [arrayColumn]: [...current, value] });
}

/** Remove a uid from a Postgres `text[]` column (Firestore `arrayRemove`). */
export async function removeFromArray(
  table: string,
  idColumn: string,
  id: string,
  arrayColumn: string,
  value: string,
): Promise<void> {
  const row = await getRow(table, idColumn, id);
  const current: string[] = Array.isArray(row?.[arrayColumn]) ? row![arrayColumn] : [];
  if (!current.includes(value)) return;
  await updateRow(table, idColumn, id, {
    [arrayColumn]: current.filter((item) => item !== value),
  });
}
