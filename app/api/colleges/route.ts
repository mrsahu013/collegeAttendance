/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/colleges/route.ts
 */

/**
 * Colleges API - Admin campus setup.
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import {
  ApiError,
  assertText,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";

// FIREBASE ROLLBACK NOTE: the Firestore version used adminDb() `.add`/doc
// `.update`/`.delete` with camelCase keys. Restore @/lib/firebase/admin to
// roll back; Supabase writes snake_case columns from supabase/schema.sql.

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
    assertText(body.city, "City", 80); // keep the old request validation

    const db = supabaseAdmin();
    // Firestore `.add()` generated a doc id; Postgres needs one explicitly.
    // Note: the colleges table in supabase/schema.sql has no city/status/created_by
    // columns, so only schema columns are persisted (mapper defaults supply them
    // to the UI). FIREBASE ROLLBACK: restore the original camelCase doc here.
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const { error: insertError } = await db.from("colleges").upsert({
      id,
      name,
      code,
      created_at: now,
      updated_at: now,
    });
    if (insertError) throw new Error(insertError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created college",
      target: name,
    });

    return NextResponse.json({ ok: true, collegeId: id });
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

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updates.name = assertText(body.name, "College name", 120);
    if (body.code !== undefined) updates.code = assertText(body.code, "College code", 20).toUpperCase();
    // city/status are not columns in supabase/schema.sql; validation stays,
    // the mapper defaults status to active for the UI (Firebase rollback restores them).
    if (body.city !== undefined) assertText(body.city, "City", 80);
    // status has no column either; the UI mapper defaults it to "active".

    const db = supabaseAdmin();
    const { data: snap } = await db
      .from("colleges")
      .select("*")
      .eq("id", collegeId)
      .maybeSingle();
    if (!snap) {
      return NextResponse.json({ error: "College not found." }, { status: 404 });
    }
    const { error: updateError } = await db
      .from("colleges")
      .update(updates)
      .eq("id", collegeId);
    if (updateError) throw new Error(updateError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated college",
      target: String((snap as any).name ?? collegeId),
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

    const db = supabaseAdmin();
    const { data: snap } = await db
      .from("colleges")
      .select("*")
      .eq("id", collegeId)
      .maybeSingle();
    if (!snap) return NextResponse.json({ error: "College not found." }, { status: 404 });

    // block if branches still reference this college
    const { data: branches } = await db
      .from("branches")
      .select("id")
      .eq("college_id", collegeId)
      .limit(1);
    if (branches?.length) throw new ApiError("Delete this college's branches first.", 409);

    const { error: deleteError } = await db.from("colleges").delete().eq("id", collegeId);
    if (deleteError) throw new Error(deleteError.message);
    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted college",
      target: String((snap as any).name ?? collegeId),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}