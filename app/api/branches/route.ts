/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/branches/route.ts
 */

/**
 * Branches API - Admin campus setup.
 */

import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import {
  assertText,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getCollege } from "@/lib/server/org";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin"]);
    const body = (await request.json()) as Record<string, unknown>;

    const collegeId = assertText(body.collegeId, "College");
    const college = await getCollege(collegeId);
    const name = assertText(body.name, "Branch name", 100);
    const code = assertText(body.code, "Branch code", 20).toUpperCase();

    const db = adminDb();
    const ref = await db.collection("branches").add({
      collegeId,
      collegeName: college.name,
      name,
      code,
      status: "active",
      createdAt: new Date(),
      createdBy: caller.uid,
    });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created branch",
      target: `${college.name} · ${name}`,
      collegeId,
    });

    return NextResponse.json({ ok: true, branchId: ref.id });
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
    const branchId = assertText(body.branchId, "Branch");

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.name !== undefined) updates.name = assertText(body.name, "Branch name", 100);
    if (body.code !== undefined) updates.code = assertText(body.code, "Branch code", 20).toUpperCase();
    if (body.status !== undefined) {
      updates.status = body.status === "inactive" ? "inactive" : "active";
    }

    const ref = adminDb().doc(`branches/${branchId}`);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }
    await ref.update(updates);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated branch",
      target: String(snap.data()?.name ?? branchId),
      collegeId: String(snap.data()?.collegeId ?? ""),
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
    const branchId = assertText(body.branchId, "Branch");

    const db = adminDb();
    const ref = db.collection("branches").doc(branchId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Branch not found." }, { status: 404 });

    await ref.delete();
    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted branch",
      target: String(snap.data()?.name ?? branchId),
      collegeId: String(snap.data()?.collegeId ?? ""),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}