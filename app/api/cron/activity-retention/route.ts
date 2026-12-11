/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/cron/activity-retention/route.ts
 */

/**
 * Scheduled job - prunes old activity logs.
 */

import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/server/auth";
import { assertCron } from "@/lib/server/cron";
import { pruneActivityLogs } from "@/lib/server/activity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    assertCron(request);
    const retentionDays = Number(process.env.ACTIVITY_RETENTION_DAYS ?? 365);
    const deleted = await pruneActivityLogs(retentionDays);
    return NextResponse.json({ ok: true, deleted, retentionDays });
  } catch (error) {
    return handleApiError(error);
  }
}
