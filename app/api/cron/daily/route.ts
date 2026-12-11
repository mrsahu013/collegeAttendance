/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/cron/daily/route.ts
 */

import { NextResponse } from "next/server";

import { syncAllAlerts } from "@/lib/server/alerts";
import { pruneActivityLogs } from "@/lib/server/activity";
import { handleApiError } from "@/lib/server/auth";
import { assertCron } from "@/lib/server/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One daily cron covers attendance alerts and activity retention. */
export async function GET(request: Request) {
  try {
    assertCron(request);

    const alerts = await syncAllAlerts();
    const retentionDays = Number(process.env.ACTIVITY_RETENTION_DAYS ?? 365);
    const pruned = await pruneActivityLogs(retentionDays);

    return NextResponse.json({
      ok: true,
      alerts,
      pruned,
      retentionDays,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
