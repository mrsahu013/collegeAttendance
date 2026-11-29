import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import type { DocumentData } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  assertText,
  handleApiError,
  isValidUsername,
  logActivity,
  loginEmailFor,
  normalizeUsername,
  requireUser,
} from "@/lib/server/auth";
import type { UserProfile } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function loadManagedStudent(caller: UserProfile, studentId: string) {
  const db = adminDb();
  const snap = await db.doc(`students/${studentId}`).get();
  if (!snap.exists) throw new ApiError("Student not found.", 404);
  const student = snap.data() as DocumentData;

  const sectionSnap = await db.doc(`sections/${student.sectionId}`).get();
  if (!sectionSnap.exists) throw new ApiError("Section not found.", 404);
  const section = sectionSnap.data() ?? {};

  const allowed =
    caller.role === "admin" ||
    (caller.role === "hod" && section.branchId === caller.branchId) ||
    (caller.role === "tg" && (section.tgUids ?? []).includes(caller.uid));
  if (!allowed) {
    throw new ApiError("You do not have permission for this student.", 403);
  }

  return { student, section, studentId };
}

export async function PATCH(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const studentId = assertText(body.studentId, "Student");
    const { student } = await loadManagedStudent(caller.profile, studentId);

    const name = assertText(body.name, "Student name", 100);
    const status = body.status === "inactive" ? "inactive" : "active";
    const now = new Date();
    const db = adminDb();

    // Edit roll number (== username). Keep student.id STABLE so attendance keys
    // (attendance.records[student.id], section.studentUids, userId) are preserved.
    const oldUsername = String(student.username ?? "");
    let rollNumber = String(student.rollNumber ?? oldUsername ?? "");
    let username = oldUsername;
    let newEmail: string | null = null;

    if (body.rollNumber !== undefined) {
      rollNumber = assertText(body.rollNumber, "Roll number", 30);
      username = normalizeUsername(rollNumber);
      if (!isValidUsername(username)) {
        throw new ApiError("Roll number can only use letters, numbers, dots, dashes and underscores.");
      }
      const newUsernameLower = username.toLowerCase();
      const oldUsernameLower = oldUsername.toLowerCase();
      if (newUsernameLower !== oldUsernameLower) {
        const clash = await db.doc(`usernames/${newUsernameLower}`).get();
        if (clash.exists) throw new ApiError("That roll number (username) is already taken.", 409);
        newEmail = loginEmailFor(username);
      }
    }

    const studentUpdate: Record<string, unknown> = { name, status, updatedAt: now, rollNumber, username };
    await db.doc(`students/${studentId}`).update(studentUpdate);

    if (student.userId) {
      const userUpdate: Record<string, unknown> = { name, status, updatedAt: now, rollNumber, username };
      if (newEmail) userUpdate.email = newEmail;
      await db.doc(`users/${student.userId}`).update(userUpdate);

      const authUpdate: Record<string, unknown> = { displayName: name, disabled: status === "inactive" };
      if (newEmail) authUpdate.email = newEmail;
      await adminAuth().updateUser(String(student.userId), authUpdate);

      // rename usernames/ key
      const newUsernameLower = username.toLowerCase();
      const oldUsernameLower = oldUsername.toLowerCase();
      if (newUsernameLower !== oldUsernameLower) {
        const unameSnap = await db.doc(`usernames/${oldUsernameLower}`).get();
        if (unameSnap.exists) {
          const data = unameSnap.data() ?? {};
          await db.doc(`usernames/${oldUsernameLower}`).delete().catch(() => {});
          await db.doc(`usernames/${newUsernameLower}`).set({
            ...data, username, email: newEmail ?? data.email, usernameLower: newUsernameLower,
          }, { merge: true });
        }
      }
    }

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "updated student",
      target: name,
      collegeId: String(student.collegeId ?? ""),
      branchId: String(student.branchId ?? ""),
    });

    return NextResponse.json({ ok: true, username, rollNumber });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const studentId = assertText(body.studentId, "Student");
    const { student } = await loadManagedStudent(caller.profile, studentId);
    const db = adminDb();

    const userId = String(student.userId ?? "");
    const username = String(student.username ?? "");

    if (userId) {
      await adminAuth().deleteUser(userId).catch(() => undefined);
    }

    const batch = db.batch();
    batch.delete(db.doc(`students/${studentId}`));
    if (userId) batch.delete(db.doc(`users/${userId}`));
    if (username) batch.delete(db.doc(`usernames/${username}`));
    batch.update(db.doc(`sections/${student.sectionId}`), {
      studentUids: FieldValue.arrayRemove(userId),
      studentCount: FieldValue.increment(-1),
      updatedAt: new Date(),
    });
    await batch.commit();

    await logActivity({
      actorUid: caller.uid,
      actorName: caller.profile.name,
      role: caller.profile.role,
      action: "removed student",
      target: String(student.name ?? studentId),
      collegeId: String(student.collegeId ?? ""),
      branchId: String(student.branchId ?? ""),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
