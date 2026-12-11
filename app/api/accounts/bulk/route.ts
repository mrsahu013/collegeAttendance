/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/accounts/bulk/route.ts
 */

/**
 * Bulk account operations (create/delete many accounts in one request).
 */

import { NextResponse } from "next/server";

import {
  deleteAccount,
  resetAccountPassword,
  updateAccountStatus,
} from "@/lib/server/accounts";
import {
  ApiError,
  assertPassword,
  handleApiError,
  logActivity,
  requireUser,
} from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = ["activate", "deactivate", "delete", "resetPassword"] as const;
type BulkAction = (typeof ACTIONS)[number];

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? "") as BulkAction;
    if (!ACTIONS.includes(action)) throw new ApiError("Unknown bulk action.");
    if (!Array.isArray(body.uids) || body.uids.length === 0) {
      throw new ApiError("Select at least one account.");
    }
    if (body.uids.length > 50) throw new ApiError("Select up to 50 accounts at a time.");

    const uids = [...new Set(body.uids.map((uid) => String(uid)).filter(Boolean))];
    const password = action === "resetPassword" ? String(body.password ?? "") : "";
    if (action === "resetPassword") assertPassword(password);

    const succeeded: string[] = [];
    const failed: Array<{ uid: string; error: string }> = [];

    for (const uid of uids) {
      try {
        if (action === "activate" || action === "deactivate") {
          await updateAccountStatus(caller.profile, { uid, status: action });
        } else if (action === "delete") {
          await deleteAccount(caller.profile, { uid });
        } else {
          await resetAccountPassword(caller.profile, { uid, password });
        }
        succeeded.push(uid);
      } catch (error) {
        failed.push({
          uid,
          error: error instanceof Error ? error.message : "Could not update account.",
        });
      }
    }

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: `bulk ${action}`,
      target: `${succeeded.length} account${succeeded.length === 1 ? "" : "s"}`,
      category: "user",
      collegeId: caller.profile.collegeId,
      branchId: caller.profile.branchId,
    });

    return NextResponse.json({ ok: failed.length === 0, succeeded, failed });
  } catch (error) {
    return handleApiError(error);
  }
}
