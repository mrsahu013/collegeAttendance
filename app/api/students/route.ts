/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/students/route.ts
 */

/**
 * Student records API (create, update, delete) used by Admin/HOD/TG.
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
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

/**
 * FIREBASE ROLLBACK NOTE:
 *   This route used adminAuth().updateUser/deleteUser and adminDb() doc/batch
 *   writes. Restore @/lib/firebase/admin plus the old camelCase student docs
 *   (and lib/server/*.ts) to roll back. Supabase uses snake_case rows and
 *   Auth Admin methods; the HTTP contract is unchanged.
 */

type Db = ReturnType<typeof supabaseAdmin>;

/** public.students row -> the camelCase student shape used by this route. */
function studentFromRow(row: any) {
  return {
    ...row,
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    sectionId: String(row.section_id ?? ""),
    classId: String(row.class_id ?? ""),
    collegeId: String(row.college_id ?? ""),
    branchId: String(row.branch_id ?? ""),
    rollNumber: String(row.roll_number ?? ""),
    batch: String(row.batch ?? ""),
    email: String(row.email ?? ""),
  } as Record<string, any>;
}

/**
 * Firestore student docs stored `userId`/`username` directly. The Postgres
 * students table has no such columns, so recover the link from users
 * (linked_student_id for a parent, or section + roll number for the student).
 */
async function linkedUserFor(db: Db, studentId: string, student: Record<string, any>) {
  const byLink = await db
    .from("users")
    .select("uid, username")
    .eq("linked_student_id", studentId)
    .maybeSingle();
  if (byLink.data) {
    student.userId = String(byLink.data.uid ?? "");
    student.username = String(byLink.data.username ?? student.rollNumber ?? "");
    return;
  }
  if (student.sectionId && student.rollNumber) {
    const byRoll = await db
      .from("users")
      .select("uid, username")
      .eq("section_id", student.sectionId)
      .eq("roll_number", student.rollNumber)
      .limit(1);
    if (byRoll.data?.length) {
      student.userId = String((byRoll.data[0] as any).uid ?? "");
      student.username = String((byRoll.data[0] as any).username ?? student.rollNumber);
      return;
    }
  }
  student.username = String(student.rollNumber ?? "");
}

// Loader/getter: reads and returns data for `loadManagedStudent`.
async function loadManagedStudent(caller: UserProfile, studentId: string) {
  const db = supabaseAdmin();
  const { data: row } = await db
    .from("students")
    .select("*")
    .eq("id", studentId)
    .maybeSingle();
  if (!row) throw new ApiError("Student not found.", 404);
  const student = studentFromRow(row);
  await linkedUserFor(db, studentId, student);

  const { data: sectionRow } = await db
    .from("sections")
    .select("*")
    .eq("id", student.sectionId)
    .maybeSingle();
  if (!sectionRow) throw new ApiError("Section not found.", 404);
  const section = {
    ...(sectionRow as any),
    branchId: String((sectionRow as any).branch_id ?? ""),
    collegeId: String((sectionRow as any).college_id ?? ""),
    tgUids: Array.isArray((sectionRow as any).tg_uids) ? (sectionRow as any).tg_uids : [],
    crUids: Array.isArray((sectionRow as any).cr_uids) ? (sectionRow as any).cr_uids : [],
  };

  const allowed =
    caller.role === "admin" ||
    (caller.role === "hod" && section.branchId === caller.branchId) ||
    (caller.role === "tg" && section.tgUids.includes(caller.uid));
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
    const now = new Date().toISOString();
    const db = supabaseAdmin();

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
        // Firestore usernames/{lower} doc -> public.usernames primary key.
        const { data: clash } = await db
          .from("usernames")
          .select("username")
          .eq("username", newLower)
          .maybeSingle();
        if (clash) throw new ApiError("That roll number (username) is already taken.", 409);
        newEmail = loginEmailFor(username);
      }
    }

    // Firestore merge-update -> Supabase UPDATE on snake_case columns.
    // students has no status/username columns (those live on users/usernames).
    const { error: studentError } = await db
      .from("students")
      .update({ name, roll_number: rollNumber, updated_at: now })
      .eq("id", studentId);
    if (studentError) throw new Error(studentError.message);

    if (student.userId) {
      const userUpdate: Record<string, any> = {
        name,
        status,
        roll_number: rollNumber,
        username,
        updated_at: now,
      };
      if (newEmail) userUpdate.email = newEmail;
      const authUpdate: Record<string, any> = {
        user_metadata: { name, username },
      };
      if (newEmail) authUpdate.email = newEmail;

      // A roll number is also the username and the default password. If the
      // student is still using the generated password, keep that promise after
      // a roll change. Never overwrite a password the student chose themselves.
      const { data: userSnap } = await db
        .from("users")
        .select("*")
        .eq("uid", student.userId)
        .maybeSingle();
      const usingGeneratedPassword = userSnap
        ? (userSnap as any).must_change_password !== false
        : true;
      if (rollChanged && usingGeneratedPassword) {
        initialPassword = studentInitialPassword(username);
        authUpdate.password = initialPassword;
        userUpdate.must_change_password = true;
      }

      const { error: userError } = await db
        .from("users")
        .update(userUpdate)
        .eq("uid", student.userId);
      if (userError) throw new Error(userError.message);

      // Supabase Auth Admin replaces adminAuth().updateUser().
      const { error: authError } = await db.auth.admin.updateUserById(
        String(student.userId),
        authUpdate as any,
      );
      if (authError) throw new Error(authError.message);

      const newLower = username.toLowerCase();
      if (newLower !== oldUsername && oldUsername) {
        const { data: unameSnap } = await db
          .from("usernames")
          .select("*")
          .eq("username", oldUsername)
          .maybeSingle();
        if (unameSnap) {
          await db.from("usernames").delete().eq("username", oldUsername);
          // Firestore set(..., {merge:true}) -> Supabase upsert (PK = username).
          const { error: unameError } = await db.from("usernames").upsert({
            ...(unameSnap as any),
            username: newLower,
            email: newEmail ?? (unameSnap as any).email,
          });
          if (unameError) throw new Error(unameError.message);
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
    const db = supabaseAdmin();

    const userId = String(student.userId ?? "");
    const username = String(student.username ?? "").toLowerCase();

    if (userId) {
      // Supabase Auth Admin replaces adminAuth().deleteUser().
      await (db.auth.admin.deleteUser(userId) as any).catch(() => undefined);
    }

    // Firestore batch() -> sequential Supabase deletes/upserts.
    const { error: studentError } = await db.from("students").delete().eq("id", studentId);
    if (studentError) throw new Error(studentError.message);
    if (userId) {
      const { error: userError } = await db.from("users").delete().eq("uid", userId);
      if (userError) throw new Error(userError.message);
    }
    if (username) {
      const { error: unameError } = await db.from("usernames").delete().eq("username", username);
      if (unameError) throw new Error(unameError.message);
    }
    // sections has no student_uids/student_count columns in supabase/schema.sql;
    // the Firestore arrayRemove/increment equivalents are therefore no-ops.
    await db
      .from("sections")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", student.sectionId);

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
