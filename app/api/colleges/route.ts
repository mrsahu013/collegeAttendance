/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/colleges/route.ts
 */

/**
 * Colleges API - Admin campus setup.
 */

import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  assertText,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as Record<string, unknown>;

    const name = assertText(body.name, "College name", 120);
    const code = assertText(body.code, "College code", 20).toUpperCase();
    const city = assertText(body.city, "City", 80);

    const db = adminDb();
    const ref = await db.collection("colleges").add({
      name,
      code,
      city,
      status: "active",
      createdAt: new Date(),
      createdBy: caller.uid,
    });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created college",
      target: name,
    });

    return NextResponse.json({ ok: true, collegeId: ref.id });
  } catch (error) {
    return handleApiError(error);
  }
}

// HTTP handler `PATCH` for this route.
export async function PATCH(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as Record<string, unknown>;
    const collegeId = assertText(body.collegeId, "College");

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.name !== undefined) updates.name = assertText(body.name, "College name", 120);
    if (body.code !== undefined) updates.code = assertText(body.code, "College code", 20).toUpperCase();
    if (body.city !== undefined) updates.city = assertText(body.city, "City", 80);
    if (body.status !== undefined) {
      updates.status = body.status === "inactive" ? "inactive" : "active";
    }

    const ref = adminDb().doc(`colleges/${collegeId}`);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "College not found." }, { status: 404 });
    }
    await ref.update(updates);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated college",
      target: String(snap.data()?.name ?? collegeId),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

// Mutation helper: `DELETE` performs a write/change.
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as Record<string, unknown>;
    const collegeId = assertText(body.collegeId, "College");

    const db = adminDb();
    const ref = db.collection("colleges").doc(collegeId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "College not found." }, { status: 404 });

    // block if branches still reference this college
    const branches = await db.collection("branches").where("collegeId", "==", collegeId).limit(1).get();
    if (!branches.empty) throw new ApiError("Delete this college's branches first.", 409);

    await ref.delete();
    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted college",
      target: String(snap.data()?.name ?? collegeId),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}