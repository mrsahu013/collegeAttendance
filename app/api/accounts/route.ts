/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/accounts/route.ts
 */

/**
 * Accounts API - create/update/delete/reset staff and student accounts.
 * Delegates to lib/server/accounts.ts for username + batch logic.
 * Role checks happen via requireUser/requireRole.
 */

import { NextResponse } from "next/server";

import {
  createAccount,
  deleteAccount,
  resetAccountPassword,
  updateAccountEmail,
  updateAccountStatus,
  updateAccountUsername,
  updateParentAccount,
} from "@/lib/server/accounts";
import { handleApiError, requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const result = await createAccount(caller.profile, body);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

// HTTP handler `PATCH` for this route.
export async function PATCH(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;

    if (body.parentProfile) {
      const result = await updateParentAccount(caller.profile, body);
      return NextResponse.json(result);
    }

    if (body.username) {
      const result = await updateAccountUsername(caller.profile, body);
      return NextResponse.json(result);
    }

    if (body.password) {
      const result = await resetAccountPassword(caller.profile, body);
      return NextResponse.json(result);
    }

    if (body.email) {
      const result = await updateAccountEmail(caller.profile, body);
      return NextResponse.json(result);
    }

    const result = await updateAccountStatus(caller.profile, body);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

// Mutation helper: `DELETE` performs a write/change.
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const result = await deleteAccount(caller.profile, body);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
