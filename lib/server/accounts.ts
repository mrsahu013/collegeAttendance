/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/accounts.ts — SUPABASE VERSION.
 *
 *   compensating cleanup on failure (Supabase has no cross-table client txn).
 *   `adminAuth()` -> `supabaseAdmin().auth.admin`, `users/{uid}` -> public.users,
 *   `usernames/{name}` -> public.usernames (snake_case columns). Restore the
 *   are unchanged, so API routes compile untouched.
 */

/**
 * Account/student creation engine.
 * Handles username reservation, batch persistence, password rules,
 * TG batch inheritance, and skipping counter update on reused numbers.
 */

import { supabaseAdmin } from "@/lib/supabase/server";
import { mapUser } from "@/lib/supabase/mappers";
import type { Role, UserProfile } from "@/lib/types";
import {
  ApiError,
  assertPassword,
  assertText,
  isValidUsername,
  loginEmailFor,
  logActivity,
  normalizeUsername,
  requireRole,
} from "./auth";
import { getBranchContext, getSectionContext } from "./org";
import { counterUpdate, getNextUsername } from "./generated-username";
import {
  appendToArray,
  deleteRow,
  getRow,
  getRows,
  insertRow,
  removeFromArray,
  updateRow,
  upsertRow,
  type Row,
} from "./db-helpers";

// Helper function `studentInitialPassword`.
export function studentInitialPassword(username: string) {
  return username.length >= 6 ? username : username.padStart(6, "0");
}

// Helper function `assignmentId`.
function assignmentId(sectionId: string, uid: string) {
  return `${sectionId}__${uid}`;
}

async function authUserByEmail(email: string) {
  const { data, error } = await supabaseAdmin().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(error.message);
  return (data?.users ?? []).find(
    (user) => (user.email ?? "").toLowerCase() === email.toLowerCase(),
  );
}

async function authUpdate(uid: string, attributes: Record<string, unknown>) {
  const { error } = await supabaseAdmin().auth.admin.updateUserById(uid, attributes as any);
  if (error) throw new Error(error.message);
}

async function authDelete(uid: string) {
  const { error } = await supabaseAdmin().auth.admin.deleteUser(uid);
  if (error) throw new Error(error.message);
}

async function sectionsWithTg(uid: string): Promise<Row[]> {
  const { data, error } = await supabaseAdmin()
    .from("sections")
    .select("*")
    .contains("tg_uids", [uid]);
  if (error) throw new Error(error.message);
  return (data as Row[]) ?? [];
}

// Boolean check used for conditional logic: `canManageTarget`.
function canManageTarget(caller: UserProfile, target: UserProfile) {
  if (caller.role === "admin") return true;
  if (caller.role === "hod") {
    return (
      ["tg", "cr", "student", "parent"].includes(target.role) &&
      !!target.branchId &&
      target.branchId === caller.branchId
    );
  }
  if (caller.role === "tg") {
    return ["cr", "student", "parent"].includes(target.role);
  }
  return false;
}

// Mutation helper: `createAccount` performs a write/change.
export async function createAccount(caller: UserProfile, body: Record<string, unknown>) {
  const role = body.role as Role;
  if (!["hod", "tg", "cr", "student", "parent"].includes(role)) {
    throw new ApiError("Unknown account role.");
  }

  if (role === "hod") requireRole(caller, ["admin"]);
  else if (role === "tg") requireRole(caller, ["hod"]);
  else if (role === "parent") requireRole(caller, ["admin", "hod", "tg"]);
  else requireRole(caller, ["hod", "tg"]);

  const name = assertText(body.name, "Name", 100);

  let collegeId = "";
  let collegeName = "";
  let branchId = "";
  let branchName = "";
  let classId = "";
  let sectionId = "";
  let sectionName = "";
  let rollNumber = "";
  let sectionIds: string[] = [];
  let linkedStudentId = "";
  let linkedStudentName = "";
  const batch = String(body.batch ?? "").trim().slice(0, 20);

  if (role === "hod") {
    collegeId = assertText(body.collegeId, "College");
    branchId = assertText(body.branchId, "Branch");
    const context = await getBranchContext(branchId);
    if (context.collegeId !== collegeId) {
      throw new ApiError("That branch does not belong to the selected college.");
    }
    collegeName = context.collegeName;
    branchName = context.branchName;
  } else if (role === "tg") {
    collegeId = caller.collegeId ?? "";
    branchId = caller.branchId ?? "";
    if (!branchId) throw new ApiError("Your HOD account has no branch.");
    const context = await getBranchContext(branchId);
    collegeName = context.collegeName;
    branchName = context.branchName;

    const requested = Array.isArray(body.sectionIds)
      ? body.sectionIds.map((value) => String(value)).filter(Boolean)
      : [];
    for (const requestedSection of requested) {
      const sectionContext = await getSectionContext(requestedSection);
      if (sectionContext.branchId !== branchId) {
        throw new ApiError("A selected section is outside your branch.");
      }
    }
    sectionIds = requested;
  } else {
    const child = role === "parent"
      ? await getRow("students", "id", assertText(body.linkedStudentId, "Student"))
      : null;
    if (role === "parent" && !child) {
      throw new ApiError("Linked student not found.", 404);
    }
    linkedStudentId = child ? String(child.id) : "";
    linkedStudentName = String(child?.name ?? "");

    sectionId = role === "parent"
      ? String(child?.section_id ?? "")
      : assertText(body.sectionId, "Section");
    const context = await getSectionContext(sectionId);
    if (caller.role === "hod" && context.branchId !== caller.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
    if (
      caller.role === "tg" &&
      !(context.section.tgUids ?? []).includes(caller.uid)
    ) {
      throw new ApiError("That section is not assigned to you.", 403);
    }
    collegeId = context.collegeId;
    collegeName = context.collegeName;
    branchId = context.branchId;
    branchName = context.branchName;
    classId = context.classId;
    sectionName = context.sectionName;
  }

  let username = "";
  let password = "";
  let initialPassword: string | undefined;
  let usernameInfo: {
    username: string;
    prefix: string;
    sequence: number;
    reused: boolean;
  } | null = null;

  if (role === "student") {
    rollNumber = assertText(body.rollNumber, "Roll number", 30);
    username = normalizeUsername(rollNumber);
    if (!isValidUsername(username)) {
      throw new ApiError(
        "Roll numbers can only use letters, numbers, dots, dashes and underscores.",
      );
    }
    password = studentInitialPassword(username);
    initialPassword = password;
  } else {
    const requested = normalizeUsername(body.username);
    if (requested) {
      username = requested;
      if (!isValidUsername(username)) {
        throw new ApiError(
          "Username must be 2–30 characters: letters, numbers, dots, dashes or underscores.",
        );
      }
    } else {
      usernameInfo = await getNextUsername({
        collegeId,
        role: role as "hod" | "tg" | "cr" | "parent",
        sectionId: sectionId || sectionIds[0] || undefined,
      });
      username = usernameInfo.username;
    }
    password = String(body.password ?? "");
    assertPassword(password);
  }

  const email = loginEmailFor(username);
  const existing = await getRow("usernames", "username", username);
  if (existing) throw new ApiError("That username is already taken.", 409);

  if (role === "student") {
    const studentId = `${sectionId}__${username}`;
    if (await getRow("students", "id", studentId)) {
      throw new ApiError("That roll number already exists in this section.", 409);
    }
  }

  const { data: created, error: createError } = await supabaseAdmin().auth.admin.createUser({
    email,
    password,
    user_metadata: { name, username },
    email_confirm: true,
  });
  if (createError) {
    const message = String(createError.message ?? "").toLowerCase();
    if (message.includes("already") || message.includes("registered") || message.includes("exists")) {
      throw new ApiError("That username is already taken.", 409);
    }
    throw createError;
  }
  const uid = created.user?.id;
  if (!uid) throw new Error("Could not create the auth user.");

  const now = new Date().toISOString();
  // public.users columns are snake_case (see supabase/schema.sql).
  const profile: Row = {
    uid,
    name,
    username,
    role,
    email,
    status: "active",
    must_change_password: false,
    created_at: now,
    updated_at: now,
  };
  if (collegeId) profile.college_id = collegeId;
  if (collegeName) profile.college_name = collegeName;
  if (branchId) profile.branch_id = branchId;
  if (branchName) profile.branch_name = branchName;
  if (classId) profile.class_id = classId;
  if (sectionId) profile.section_id = sectionId;
  if (sectionName) profile.section_name = sectionName;
  if (linkedStudentId) profile.linked_student_id = linkedStudentId;
  if (linkedStudentName) profile.linked_student_name = linkedStudentName;
  if (rollNumber) profile.roll_number = rollNumber;
  if (body.rollNumber && role === "cr") profile.roll_number = String(body.rollNumber);
  if (batch) profile.batch = batch;

  try {
    // Supabase applies the writes in order and rolls back manually on failure.
    await insertRow("users", profile);
    await insertRow("usernames", { username, uid, email, role, created_at: now });
    // A recycled random number must not move the counter: skip the counter
    // write entirely so `next` stays at its exhausted value.
    if (usernameInfo && !usernameInfo.reused) {
      await upsertRow(
        "username_counters",
        counterUpdate(usernameInfo.prefix, usernameInfo.sequence),
        "prefix",
      );
    }

    if (role === "hod") {
      // but the Supabase `branches` table has no such columns. The HOD link is
      // kept on `users.branch_id`; only touch the timestamp here.
      await updateRow("branches", "id", branchId, { updated_at: now }).catch(() => undefined);
    }

    if (role === "tg") {
      for (const assignedSection of sectionIds) {
        await insertRow("tg_assignments", {
          id: assignmentId(assignedSection, uid),
          section_id: assignedSection,
          tg_uid: uid,
        });
        await appendToArray("sections", "id", assignedSection, "tg_uids", uid);
      }
    }

    if (role === "cr") {
      await insertRow("cr_assignments", {
        id: assignmentId(sectionId, uid),
        section_id: sectionId,
        cr_uid: uid,
      });
      await appendToArray("sections", "id", sectionId, "cr_uids", uid);
    }

    if (role === "student") {
      const studentId = `${sectionId}__${username}`;
      await insertRow("students", {
        id: studentId,
        name,
        roll_number: rollNumber,
        section_id: sectionId,
        class_id: classId,
        branch_id: branchId,
        college_id: collegeId,
        batch,
        created_at: now,
        updated_at: now,
      });
      await updateRow("sections", "id", sectionId, {
        ...(batch ? { batch } : {}),
        updated_at: now,
      }).catch(() => undefined);
    }

    await insertRow("activity_logs", {
      actor_uid: caller.uid,
      actor_name: caller.name,
      role: caller.role,
      action: `created ${role.toUpperCase()} account`,
      target: name,
      category: "user",
      college_id: collegeId || caller.collegeId || "",
      branch_id: branchId || caller.branchId || "",
      created_at: now,
    });
  } catch (error) {
    await Promise.allSettled([
      authDelete(uid).catch(() => undefined),
      deleteRow("usernames", "username", username).catch(() => undefined),
      deleteRow("users", "uid", uid).catch(() => undefined),
    ]);
    throw error;
  }

  return {
    ok: true,
    uid,
    username,
    role,
    initialPassword,
  };
}

// CRs in sections assigned to a TG (for cascade actions when TG removed/deactivated).
async function crsInSectionsOfTg(uid: string): Promise<string[]> {
  const sections = await sectionsWithTg(uid);
  const crUids = new Set<string>();
  sections.forEach((section) => {
    ((section.cr_uids ?? []) as string[]).forEach((crUid) => crUids.add(crUid));
  });
  return [...crUids];
}

// Helper function `setAccountStatus`.
async function setAccountStatus(uid: string, status: "active" | "inactive") {
  await authUpdate(uid, { ban_duration: status === "inactive" ? "876000h" : "none" }).catch(() => {});
  await updateRow("users", "uid", uid, {
    status,
    updated_at: new Date().toISOString(),
  }).catch(() => {});
}

// Mutation helper: `deleteCrUser` performs a write/change.
async function deleteCrUser(crUid: string) {
  const cr = await getRow("users", "uid", crUid);
  if (!cr) return;
  const sectionId = String(cr.section_id ?? "");
  const username = String(cr.username ?? "").toLowerCase();
  if (sectionId) {
    await removeFromArray("sections", "id", sectionId, "cr_uids", crUid).catch(() => {});
    await deleteRow("cr_assignments", "id", `${sectionId}__${crUid}`).catch(() => {});
  }
  if (username) await deleteRow("usernames", "username", username).catch(() => {});
  await deleteRow("users", "uid", crUid).catch(() => {});
  await authDelete(crUid).catch(() => {});
}

// Mutation helper: `updateAccountUsername` performs a write/change.
export async function updateAccountUsername(
  caller: UserProfile,
  body: Record<string, unknown>,
) {
  const uid = assertText(body.uid, "Account");
  const username = normalizeUsername(body.username);
  if (!isValidUsername(username)) {
    throw new ApiError(
      "Username must be 2–30 characters: letters, numbers, dots, dashes or underscores.",
    );
  }

  const row = await getRow("users", "uid", uid);
  if (!row) throw new ApiError("Account not found.", 404);
  const target = mapUser(row) as UserProfile;

  if (target.role === "hod") requireRole(caller, ["admin"]);
  else if (target.role === "tg") requireRole(caller, ["hod"]);
  else if (target.role !== "parent") {
    throw new ApiError("Username editing is only available for HOD, TG and parent accounts.");
  }
  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }
  if (caller.role === "tg") {
    const section = target.sectionId
      ? await getRow("sections", "id", target.sectionId)
      : null;
    if (!section || !((section.tg_uids ?? []) as string[]).includes(caller.uid)) {
      throw new ApiError("You do not manage this account's section.", 403);
    }
  }

  const oldUsername = String(target.username ?? "").toLowerCase();
  const newUsername = username.toLowerCase();
  if (newUsername === oldUsername) return { ok: true, username: target.username };
  if (newUsername === "admin") throw new ApiError("That username is reserved.", 409);
  if (await getRow("usernames", "username", newUsername)) {
    throw new ApiError("That username is already taken.", 409);
  }

  const oldEmail = String(target.email ?? "");
  const domain = oldEmail.includes("@")
    ? oldEmail.slice(oldEmail.indexOf("@"))
    : `@${(process.env.LOGIN_EMAIL_DOMAIN ?? "sahu.invalid").trim().replace(/^@/, "")}`;
  const newEmail = `${username}${domain}`;

  const clash = await authUserByEmail(newEmail);
  if (clash && clash.id !== uid) throw new ApiError("That email is already in use.", 409);

  await authUpdate(uid, { email: newEmail });
  await updateRow("users", "uid", uid, {
    username,
    email: newEmail,
    updated_at: new Date().toISOString(),
  });

  const oldRow = oldUsername ? await getRow("usernames", "username", oldUsername) : null;
  // Supabase uses the lowercase username itself as the primary key.
  await upsertRow(
    "usernames",
    {
      username: newUsername,
      uid,
      email: newEmail,
      role: target.role,
      created_at: oldRow?.created_at ?? new Date().toISOString(),
    },
    "username",
  );
  if (oldUsername && oldUsername !== newUsername) {
    await deleteRow("usernames", "username", oldUsername).catch(() => undefined);
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: "changed username",
    target: `${oldUsername} → ${username}`,
    category: "user",
    collegeId: target.collegeId,
    branchId: target.branchId,
  });

  return { ok: true, username };
}

// Mutation helper: `updateParentAccount` edits a parent's name and mobile (username).
export async function updateParentAccount(
  caller: UserProfile,
  body: Record<string, unknown>,
) {
  const uid = assertText(body.uid, "Account");
  const row = await getRow("users", "uid", uid);
  if (!row) throw new ApiError("Account not found.", 404);
  const target = mapUser(row) as UserProfile;
  if (target.role !== "parent") throw new ApiError("This is not a parent account.");
  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }
  if (caller.role === "tg") {
    const section = target.sectionId
      ? await getRow("sections", "id", target.sectionId)
      : null;
    if (!section || !((section.tg_uids ?? []) as string[]).includes(caller.uid)) {
      throw new ApiError("You do not manage this account's section.", 403);
    }
  }

  const name = body.name === undefined ? String(target.name ?? "") : assertText(body.name, "Parent name", 100);
  const mobile = body.mobile === undefined
    ? String(target.username ?? "")
    : normalizeUsername(String(body.mobile ?? "").replace(/[\s-]/g, ""));
  if (!/^[0-9]{10,15}$/.test(mobile)) {
    throw new ApiError("Father mobile must be 10–15 digits.");
  }

  if (mobile !== String(target.username ?? "")) {
    await updateAccountUsername(caller, { uid, username: mobile });
  }
  if (name !== String(target.name ?? "")) {
    await updateRow("users", "uid", uid, {
      name,
      updated_at: new Date().toISOString(),
    });
    await authUpdate(uid, {
      user_metadata: { name, username: mobile },
    } as Record<string, unknown>);
    await logActivity({
      actorUid: caller.uid,
      actorName: caller.name,
      role: caller.role,
      action: "updated parent account",
      target: `${target.name} → ${name}`,
      category: "user",
      collegeId: target.collegeId,
      branchId: target.branchId,
    });
  }

  return { ok: true, name, mobile };
}

// Mutation helper: `updateAccountEmail` performs a write/change.
export async function updateAccountEmail(
  caller: UserProfile,
  body: Record<string, unknown>,
) {
  requireRole(caller, ["admin"]);
  const uid = assertText(body.uid, "Account");
  const email = assertText(body.email, "Email", 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError("Enter a valid email address.");
  }

  const row = await getRow("users", "uid", uid);
  if (!row) throw new ApiError("Account not found.", 404);
  const target = mapUser(row) as UserProfile;

  const clash = await authUserByEmail(email);
  if (clash && clash.id !== uid) throw new ApiError("That email is already in use.", 409);

  await authUpdate(uid, { email });
  await updateRow("users", "uid", uid, {
    email,
    updated_at: new Date().toISOString(),
  });
  const username = String(target.username ?? "").toLowerCase();
  if (username) {
    await updateRow("usernames", "username", username, { email }).catch(() => undefined);
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: "changed account email",
    target: `${target.name ?? username} → ${email}`,
    category: "user",
    collegeId: target.collegeId,
    branchId: target.branchId,
  });

  return { ok: true, email };
}

// Mutation helper: `updateAccountStatus` performs a write/change.
export async function updateAccountStatus(
  caller: UserProfile,
  body: Record<string, unknown>,
) {
  const uid = assertText(body.uid, "Account");
  const status = body.status === "inactive" ? "inactive" : "active";
  if (uid === caller.uid) throw new ApiError("You cannot change your own status.");

  const row = await getRow("users", "uid", uid);
  if (!row) throw new ApiError("Account not found.", 404);
  const target = mapUser(row) as UserProfile;

  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  if (caller.role === "tg") {
    const section = target.sectionId
      ? await getRow("sections", "id", target.sectionId)
      : null;
    if (!section || !((section.tg_uids ?? []) as string[]).includes(caller.uid)) {
      throw new ApiError("You do not manage this account's section.", 403);
    }
  }

  await authUpdate(uid, { ban_duration: status === "inactive" ? "876000h" : "none" });
  await updateRow("users", "uid", uid, {
    status,
    updated_at: new Date().toISOString(),
  });

  // Cascade: TG removed/deactivated/reactivated -> its CRs in assigned sections follow.
  if (target.role === "tg") {
    const crUids = await crsInSectionsOfTg(uid);
    for (const crUid of crUids) {
      await setAccountStatus(crUid, status);
    }
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: `${status === "inactive" ? "deactivated" : "activated"} account`,
    target: target.name,
    collegeId: target.collegeId,
    branchId: target.branchId,
  });

  return { ok: true, uid, status };
}

// Helper function `resetAccountPassword`.
export async function resetAccountPassword(
  caller: UserProfile,
  body: Record<string, unknown>,
) {
  const uid = assertText(body.uid, "Account");
  const password = String(body.password ?? "");
  assertPassword(password);

  const row = await getRow("users", "uid", uid);
  if (!row) throw new ApiError("Account not found.", 404);
  const target = mapUser(row) as UserProfile;

  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  if (caller.role === "tg") {
    const section = target.sectionId
      ? await getRow("sections", "id", target.sectionId)
      : null;
    if (!section || !((section.tg_uids ?? []) as string[]).includes(caller.uid)) {
      throw new ApiError("You do not manage this account's section.", 403);
    }
  }

  await authUpdate(uid, { password });
  await updateRow("users", "uid", uid, {
    must_change_password: false,
    updated_at: new Date().toISOString(),
  });

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: "reset password",
    target: target.name,
    collegeId: target.collegeId,
    branchId: target.branchId,
  });

  return { ok: true };
}

// Helper function `assignSection`.
export async function assignSection(caller: UserProfile, body: Record<string, unknown>) {
  const type = body.type === "tg" ? "tg" : body.type === "cr" ? "cr" : null;
  if (!type) throw new ApiError("Assignment type must be tg or cr.");
  const sectionId = assertText(body.sectionId, "Section");
  const uid = assertText(body.uid, "Account");
  const action = body.action === "unassign" ? "unassign" : "assign";

  const [section, targetRow] = await Promise.all([
    getRow("sections", "id", sectionId),
    getRow("users", "uid", uid),
  ]);
  if (!section) throw new ApiError("Section not found.", 404);
  if (!targetRow) throw new ApiError("Account not found.", 404);

  const target = mapUser(targetRow) as UserProfile;

  if (type === "tg") {
    requireRole(caller, ["hod"]);
    if (target.role !== "tg") throw new ApiError("Select a TG account.");
    if (String(section.branch_id ?? "") !== caller.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
    if (target.branchId !== String(section.branch_id ?? "")) {
      throw new ApiError("That TG belongs to another branch.");
    }
  } else {
    requireRole(caller, ["hod", "tg"]);
    if (target.role !== "cr") throw new ApiError("Select a CR account.");
    if (caller.role === "tg" && !((section.tg_uids ?? []) as string[]).includes(caller.uid)) {
      throw new ApiError("That section is not assigned to you.", 403);
    }
    if (caller.role === "hod" && String(section.branch_id ?? "") !== caller.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
  }

  const id = assignmentId(sectionId, uid);
  const table = type === "tg" ? "tg_assignments" : "cr_assignments";
  const uidColumn = type === "tg" ? "tg_uid" : "cr_uid";
  const arrayColumn = type === "tg" ? "tg_uids" : "cr_uids";

  if (action === "assign") {
    // createdAt; the Supabase tables only have id, section_id and *_uid.
    await upsertRow(table, {
      id,
      [uidColumn]: uid,
      section_id: sectionId,
    });
    await appendToArray("sections", "id", sectionId, arrayColumn, uid);
    if (type === "cr" && !target.sectionId) {
      await updateRow("users", "uid", uid, {
        section_id: sectionId,
        class_id: String(section.class_id ?? ""),
        college_id: String(section.college_id ?? ""),
        branch_id: String(section.branch_id ?? ""),
      });
    }
  } else {
    await deleteRow(table, "id", id);
    await removeFromArray("sections", "id", sectionId, arrayColumn, uid);
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: `${action === "assign" ? "assigned" : "unassigned"} ${type.toUpperCase()}`,
    target: `${target.name} · ${sectionId}`,
    collegeId: String(section.college_id ?? ""),
    branchId: String(section.branch_id ?? ""),
  });

  return { ok: true };
}

// Mutation helper: `deleteAccount` performs a write/change.
export async function deleteAccount(caller: UserProfile, body: Record<string, unknown>) {
  const uid = assertText(body.uid, "Account");
  if (uid === caller.uid) throw new ApiError("You cannot delete your own account.");
  // Hard lines: never remove safety/oversight — target a CR/HOD/TG/student you manage.
  const row = await getRow("users", "uid", uid);
  if (!row) throw new ApiError("Account not found.", 404);
  const target = mapUser(row) as UserProfile;

  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  // CR/parent scoping for TG
  if (caller.role === "tg" && (target.role === "cr" || target.role === "parent")) {
    const sectionId = target.sectionId;
    if (sectionId) {
      const section = await getRow("sections", "id", sectionId);
      if (!section || !((section.tg_uids ?? []) as string[]).includes(caller.uid)) {
        throw new ApiError("You do not manage this account's section.", 403);
      }
    }
  }

  // Remove from section assignments
  const sectionId = target.sectionId;
  if (sectionId) {
    if (target.role === "cr") {
      await removeFromArray("sections", "id", sectionId, "cr_uids", uid);
    }
  }
  // Delete assignment rows
  if (target.role === "cr" && sectionId) {
    await deleteRow("cr_assignments", "id", `${sectionId}__${uid}`).catch(() => {});
  }

  // Cascade: TG removed -> its CRs in assigned sections are deleted too.
  let crUidsToDelete: string[] = [];
  if (target.role === "tg") {
    crUidsToDelete = await crsInSectionsOfTg(uid);
  }

  // Delete username + profile + auth user
  if (target.username) {
    await deleteRow("usernames", "username", String(target.username).toLowerCase()).catch(() => {});
  }
  await deleteRow("users", "uid", uid);
  await authDelete(uid).catch(() => {});

  // Remove TG from sections' tg_uids and its assignment rows
  if (target.role === "tg") {
    const sections = await sectionsWithTg(uid);
    for (const section of sections) {
      await removeFromArray("sections", "id", String(section.id), "tg_uids", uid).catch(() => {});
    }
    const assignments = await getRows("tg_assignments", "tg_uid", uid);
    for (const assignment of assignments) {
      await deleteRow("tg_assignments", "id", String(assignment.id)).catch(() => {});
    }
    // delete its CRs
    for (const crUid of crUidsToDelete) {
      await deleteCrUser(crUid);
    }
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: `deleted ${target.role.toUpperCase()} account`,
    target: target.name,
    collegeId: target.collegeId,
    branchId: target.branchId,
  });

  return { ok: true, uid };
}
