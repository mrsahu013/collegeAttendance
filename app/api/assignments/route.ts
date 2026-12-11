/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/assignments/route.ts
 */

/**
 * Assignments API - assign/unassign a TG to a section.
 */

import { NextResponse } from "next/server";

import { assignSection } from "@/lib/server/accounts";
import { handleApiError, requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const result = await assignSection(caller.profile, body);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
