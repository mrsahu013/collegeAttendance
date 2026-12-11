/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/classes/promote/route.ts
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
import { getClass } from "@/lib/server/org";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Move a class to the next semester and archive the old semester's attendance
 * documents first. Sections, CR assignments and students are untouched.
 */
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    const { classId } = (await request.json()) as Record<string, unknown>;
    const id = assertText(classId, "Class");
    const cls = await getClass(id);

    if (caller.profile.role === "hod" && cls.branchId !== caller.profile.branchId) {
      throw new ApiError("That class is outside your department.", 403);
    }

    const current = Number(cls.semester ?? 1);
    if (!Number.isInteger(current) || current < 1 || current > 8) {
      throw new ApiError("This class has an invalid semester.");
    }
    if (current >= 8) {
      throw new ApiError("This class is already in the final semester.", 400);
    }

    const db = adminDb();
    const docs = await db.collection("attendance").where("classId", "==", id).get();

    let batch = db.batch();
    let operations = 0;
    for (const doc of docs.docs) {
      if (operations >= 450) {
        await batch.commit();
        batch = db.batch();
        operations = 0;
      }
      batch.set(db.doc(`attendance_archive/${doc.id}_s${current}`), {
        ...doc.data(),
        archivedSemester: current,
        archivedAt: new Date(),
      });
      operations += 1;
    }
    if (operations > 0) await batch.commit();

    // Promote starts a clean semester: archive is kept, live marks are removed.
    batch = db.batch();
    operations = 0;
    for (const doc of docs.docs) {
      batch.delete(doc.ref);
      operations += 1;
      if (operations >= 450) {
        await batch.commit();
        batch = db.batch();
        operations = 0;
      }
    }
    if (operations > 0) await batch.commit();

    const sections = await db.collection("sections").where("classId", "==", id).get();
    for (const section of sections.docs) {
      for (;;) {
        const history = await db
          .collection("attendance_history")
          .where("sectionId", "==", section.id)
          .limit(400)
          .get();
        if (history.empty) break;
        const historyBatch = db.batch();
        history.docs.forEach((doc) => historyBatch.delete(doc.ref));
        await historyBatch.commit();
      }
    }

    const next = current + 1;
    await db.doc(`classes/${id}`).update({
      semester: next,
      year: String(cls.name ?? ""),
      updatedAt: new Date(),
    });

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "promoted class",
      target: `${cls.name ?? id} · Sem ${current} → ${next}`,
      category: "structure",
      collegeId: String(cls.collegeId ?? ""),
      branchId: String(cls.branchId ?? ""),
    });

    return NextResponse.json({ ok: true, semester: next, archived: docs.size, deleted: docs.size });
  } catch (error) {
    return handleApiError(error);
  }
}
