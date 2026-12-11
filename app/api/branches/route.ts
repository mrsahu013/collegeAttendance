/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/branches/route.ts
 */

/**
 * Branches API - Admin campus setup.
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import {
  assertText,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getCollege } from "@/lib/server/org";

// FIREBASE ROLLBACK NOTE: replaced adminDb() collection/doc writes with
// supabaseAdmin(). Restore @/lib/firebase/admin + camelCase docs to roll back.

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

    const db = supabaseAdmin();
    // Firestore generated id -> explicit uuid. The branches table has no
    // college_name/status/created_by columns in supabase/schema.sql.
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const { error: insertError } = await db.from("branches").upsert({
      id,
      college_id: collegeId,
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
      action: "created branch",
      target: `${college.name} · ${name}`,
      collegeId,
    });

    return NextResponse.json({ ok: true, branchId: id });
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

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updates.name = assertText(body.name, "Branch name", 100);
    if (body.code !== undefined) updates.code = assertText(body.code, "Branch code", 20).toUpperCase();
    // status is not a column in supabase/schema.sql; mapper defaults to active.

    const db = supabaseAdmin();
    const { data: snap } = await db
      .from("branches")
      .select("*")
      .eq("id", branchId)
      .maybeSingle();
    if (!snap) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }
    const { error: updateError } = await db
      .from("branches")
      .update(updates)
      .eq("id", branchId);
    if (updateError) throw new Error(updateError.message);

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated branch",
      target: String((snap as any).name ?? branchId),
      collegeId: String((snap as any).college_id ?? ""),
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

    const db = supabaseAdmin();
    const { data: snap } = await db
      .from("branches")
      .select("*")
      .eq("id", branchId)
      .maybeSingle();
    if (!snap) return NextResponse.json({ error: "Branch not found." }, { status: 404 });

    const { error: deleteError } = await db.from("branches").delete().eq("id", branchId);
    if (deleteError) throw new Error(deleteError.message);
    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted branch",
      target: String((snap as any).name ?? branchId),
      collegeId: String((snap as any).college_id ?? ""),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}