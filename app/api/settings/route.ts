/**
 * Developer note: API route (server endpoint).
 * File: app/api/settings/route.ts
 */

/** Public, safe platform settings used by the UI (read-only). */
import { NextResponse } from "next/server";

import { getPlatformSettings } from "@/lib/server/settings";
import { handleApiError } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Loader/getter: reads and returns data for `GET`.
export async function GET() {
  try {
    return NextResponse.json(await getPlatformSettings());
  } catch (error) {
    return handleApiError(error);
  }
}
