/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/admin/settings/route.ts
 */

/** Admin-only platform settings: GET current values, POST a patch. */
import { NextResponse } from "next/server";

import { handleApiError, requireRole, requireUser } from "@/lib/server/auth";
import { getPlatformSettings, savePlatformSettings } from "@/lib/server/settings";
import { normalizeSettings, type PlatformSettings } from "@/lib/platform-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Loader/getter: reads and returns data for `GET`.
export async function GET(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    return NextResponse.json(await getPlatformSettings());
  } catch (error) {
    return handleApiError(error);
  }
}

// Mutation helper: `POST` performs a write/change.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as Partial<PlatformSettings>;
    const allowed: Array<keyof PlatformSettings> = [
      "attendanceStartMinutes", "attendanceEndMinutes", "attendanceMinimum",
      "attendanceAlert", "attendanceExcellent", "markingPaused", "maintenanceBanner",
    ];
    const patch: Partial<PlatformSettings> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) (patch as Record<string, unknown>)[key] = body[key];
    }
    // Reject anything that would break the window/threshold ordering.
    normalizeSettings({ ...(await getPlatformSettings()), ...patch });
    const saved = await savePlatformSettings(caller.profile, patch);
    return NextResponse.json(saved);
  } catch (error) {
    return handleApiError(error);
  }
}
