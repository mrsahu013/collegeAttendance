/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/usernames/preview/route.ts
 */

import { NextResponse } from "next/server";

import { handleApiError, requireUser } from "@/lib/server/auth";
import { getNextUsername } from "@/lib/server/generated-username";
import type { GeneratedRole } from "@/lib/generated-username";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES: GeneratedRole[] = ["hod", "tg", "cr", "parent"];

/** Read-only candidate for the create dialog. Counter is not consumed here. */
export async function POST(request: Request) {
  try {
    await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const role = ROLES.includes(body.role as GeneratedRole)
      ? (body.role as GeneratedRole)
      : "cr";
    const result = await getNextUsername({
      collegeId: body.collegeId ? String(body.collegeId) : undefined,
      sectionId: body.sectionId ? String(body.sectionId) : undefined,
      role,
    });
    return NextResponse.json({ ok: true, username: result.username });
  } catch (error) {
    return handleApiError(error);
  }
}
