/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/admin/control-data/route.ts
 */

/** Admin Control tab: table-wise record counts for the whole workspace. */
import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import { handleApiError, requireRole, requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TABLES = [
  "users", "usernames", "colleges", "branches", "classes", "sections",
  "students", "attendance", "attendance_history", "attendance_archive",
  "notifications", "weekly_reports", "periods", "tg_assignments",
  "cr_assignments", "activity_logs", "platform_settings",
] as const;

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const db = supabaseAdmin();
    const counts: Record<string, number> = {};
    await Promise.all(TABLES.map(async (table) => {
      const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
      if (!error) counts[table] = count ?? 0;
    }));
    return NextResponse.json({ counts, tables: TABLES });
  } catch (error) {
    return handleApiError(error);
  }
}
