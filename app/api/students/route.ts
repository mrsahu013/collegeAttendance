/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/students/route.ts
 */

/**
 * Student records API (create, update, delete) used by Admin/HOD/TG.
 */

import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import type { DocumentData } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { studentInitialPassword } from "@/lib/server/accounts";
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

// Loader/getter: reads and returns data for `loadManagedStudent`.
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

// HTTP handler `PATCH` for this route.
export async function PATCH(request: Request) {
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const studentId = assertText(body.studentId, "Student");
    const { student } = await loadManagedStudent(caller.profile, studentId);

    const name = assertText(body.name, "Student name", 100);
    const status =
      body.status === "inactive"
        ? "inactive"
        : body.status === "active"
          ? "active"
          : student.status === "inactive"
            ? "inactive"
            : "active";
    const now = new Date();
    const db = adminDb();

    // Edit name; optional roll number (== username). Keep student.id STABLE (attendance preserved).
    const oldUsername = String(student.username ?? "").toLowerCase();
    let rollNumber = String(student.rollNumber ?? oldUsername);
    let username = String(student.username ?? oldUsername);
    let newEmail: string | null = null;
    let rollChanged = false;
    let initialPassword: string | null = null;

    if (body.rollNumber !== undefined) {
      rollNumber = assertText(body.rollNumber, "Roll number", 30);
      username = normalizeUsername(rollNumber);
      if (!isValidUsername(username)) throw new ApiError("Roll number can only use letters, numbers, dots, dashes and underscores.");
      const newLower = username.toLowerCase();
      if (newLower !== oldUsername) {
        rollChanged = true;
        const clash = await db.doc(`usernames/${newLower}`).get();
        if (clash.exists) throw new ApiError("That roll number (username) is already taken.", 409);
        newEmail = loginEmailFor(username);
      }
    }

    await db.doc(`students/${studentId}`).update({ name, status, rollNumber, username, updatedAt: now });
    if (student.userId) {
      const userUpdate: Record<string, unknown> = { name, status, rollNumber, username, updatedAt: now };
      if (newEmail) userUpdate.email = newEmail;
      const authUpdate: Record<string, unknown> = { displayName: name, disabled: status === "inactive" };
      if (newEmail) authUpdate.email = newEmail;

      // A roll number is also the username and the default password. If the
      // student is still using the generated password, keep that promise after
      // a roll change. Never overwrite a password the student chose themselves.
      const userSnap = await db.doc(`users/${student.userId}`).get();
      const usingGeneratedPassword = userSnap.exists
        ? userSnap.data()?.mustChangePassword !== false
        : true;
      if (rollChanged && usingGeneratedPassword) {
        initialPassword = studentInitialPassword(username);
        authUpdate.password = initialPassword;
        userUpdate.mustChangePassword = true;
      }

      await db.doc(`users/${student.userId}`).update(userUpdate);
      await adminAuth().updateUser(String(student.userId), authUpdate);
      const newLower = username.toLowerCase();
      if (newLower !== oldUsername) {
        const unameSnap = await db.doc(`usernames/${oldUsername}`).get();
        if (unameSnap.exists) {
          const data = unameSnap.data() ?? {};
          await db.doc(`usernames/${oldUsername}`).delete().catch(() => {});
          await db.doc(`usernames/${newLower}`).set({ ...data, username, email: newEmail ?? data.email, usernameLower: newLower }, { merge: true });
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

    return NextResponse.json({
      ok: true,
      username,
      initialPassword,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// Mutation helper: `DELETE` performs a write/change.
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
