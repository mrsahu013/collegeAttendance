/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/activity.ts — SUPABASE VERSION.
 * FIREBASE ROLLBACK NOTE: old version used adminDb() + batch deletes; restore from git.
 */
import { supabaseAdmin } from "@/lib/supabase/server";

/** Deletes old activity entries in bounded batches. Returns the number removed. */
export async function pruneActivityLogs(olderThanDays: number, maxBatches = 25) {
  const days = Math.min(3650, Math.max(1, Math.floor(olderThanDays)));
  const cutoff = new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
  const db = supabaseAdmin();
  let deleted = 0;
  for (let i = 0; i < maxBatches; i += 1) {
    const { data, error } = await db
      .from("activity_logs")
      .select("id")
      .lt("created_at", cutoff)
      .limit(400);
    if (error || !data?.length) break;
    const ids = data.map((r: any) => r.id);
    await db.from("activity_logs").delete().in("id", ids);
    deleted += ids.length;
  }
  return deleted;
}
