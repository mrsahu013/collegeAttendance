/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/cron/attendance-alerts/route.ts
 */

/**
 * Scheduled job - refreshes low-attendance notifications.
 */

import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/server/auth";
import { assertCron } from "@/lib/server/cron";
import { syncAllAlerts } from "@/lib/server/alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    assertCron(request);
    const result = await syncAllAlerts();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
