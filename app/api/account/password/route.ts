import { NextResponse } from "next/server";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import {
  assertPassword,
  handleApiError,
  requireUser,
} from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as { password?: string };
    const updates: Record<string, unknown> = {
      mustChangePassword: false,
      updatedAt: new Date(),
    };

    if (body.password) {
      assertPassword(body.password);
      await adminAuth().updateUser(caller.uid, { password: body.password });
      updates.passwordChangedAt = new Date();
    }

    await adminDb().doc(`users/${caller.uid}`).update(updates);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
