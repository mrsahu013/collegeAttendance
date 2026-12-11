/**
 * Danger-zone workspace reset - deletes all non-admin data.
 * Guarded by typed confirmation on the client and role check here.
 */

import { NextResponse } from "next/server";

import { handleApiError, requireRole, requireUser } from "@/lib/server/auth";
import { resetWorkspace } from "@/lib/server/reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as { confirm?: string };
    if (body.confirm !== "DELETE ALL DATA") {
      throw new Error('Type "DELETE ALL DATA" to confirm.');
    }
    const result = await resetWorkspace();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
