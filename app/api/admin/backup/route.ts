/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/admin/backup/route.ts
 */

/** Admin Control tab: download a JSON backup of every Supabase table. */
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

const MAX_ROWS_PER_TABLE = 5000;

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const db = supabaseAdmin();
    const data: Record<string, unknown> = {};
    for (const table of TABLES) {
      const { data: rows, error } = await db
        .from(table)
        .select("*")
        .limit(MAX_ROWS_PER_TABLE);
      if (!error) data[table] = rows ?? [];
    }
    const filename = `college-attendance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(
      JSON.stringify({ exportedAt: new Date().toISOString(), data }, null, 2),
      {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
