/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/activity/route.ts
 */

/**
 * Activity feed API - Admin reads platform audit events.
 */

import { NextResponse } from "next/server";

import {
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { pruneActivityLogs } from "@/lib/server/activity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Mutation helper: `DELETE` performs a write/change.
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as { olderThanDays?: number };
    const deleted = await pruneActivityLogs(Number(body.olderThanDays ?? 90));

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "pruned activity log",
      target: `${deleted} older entries`,
      category: "user",
    });

    return NextResponse.json({ ok: true, deleted });
  } catch (error) {
    return handleApiError(error);
  }
}
