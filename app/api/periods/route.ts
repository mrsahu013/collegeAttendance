import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  assertText,
  handleApiError,
  logActivity,
  normalizeUsername,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getSectionContext } from "@/lib/server/org";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod", "tg"]);
    const body = (await request.json()) as Record<string, unknown>;
    const sectionId = assertText(body.sectionId, "Section");
    const name = assertText(body.name, "Period name", 40);
    const context = await getSectionContext(sectionId);

    if (caller.profile.role === "hod" && context.branchId !== caller.profile.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
    if (
      caller.profile.role === "tg" &&
      !(context.section.tgUids ?? []).includes(caller.uid)
    ) {
      throw new ApiError("That section is not assigned to you.", 403);
    }

    const periodId = normalizeUsername(body.code ?? name);
    if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(periodId)) {
      throw new ApiError("Period code can only use letters, numbers, dots, dashes and underscores.");
    }

    const ref = adminDb().doc(`periods/${sectionId}_${periodId}`);
    if ((await ref.get()).exists) throw new ApiError("That period code already exists.", 409);
    await ref.set({
      sectionId,
      name,
      code: periodId,
      order: Number(body.order ?? 0) || 0,
      collegeId: context.collegeId,
      branchId: context.branchId,
      classId: context.classId,
      createdAt: new Date(),
      createdBy: caller.uid,
    });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "created timetable period",
      target: `${context.sectionName} · ${name}`,
      category: "structure",
      collegeId: context.collegeId,
      branchId: context.branchId,
    });

    return NextResponse.json({ ok: true, periodId: ref.id });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod", "tg"]);
    const body = (await request.json()) as Record<string, unknown>;
    const sectionId = assertText(body.sectionId, "Section");
    const periodId = assertText(body.periodId, "Period");
    const context = await getSectionContext(sectionId);

    if (caller.profile.role === "hod" && context.branchId !== caller.profile.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
    if (
      caller.profile.role === "tg" &&
      !(context.section.tgUids ?? []).includes(caller.uid)
    ) {
      throw new ApiError("That section is not assigned to you.", 403);
    }

    await adminDb().doc(`periods/${sectionId}_${periodId}`).delete();

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "deleted timetable period",
      target: periodId,
      category: "structure",
      collegeId: context.collegeId,
      branchId: context.branchId,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
