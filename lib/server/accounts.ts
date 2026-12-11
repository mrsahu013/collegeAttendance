/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/accounts.ts
 */

/**
 * Account/student creation engine.
 * Handles username reservation, batch persistence, password rules,
 * TG batch inheritance, and skipping counter update on reused numbers.
 */

import type { UserRecord } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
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

// Helper function `studentInitialPassword`.
export function studentInitialPassword(username: string) {
  return username.length >= 6 ? username : username.padStart(6, "0");
}

// Helper function `assignmentId`.
function assignmentId(sectionId: string, uid: string) {
  return `${sectionId}__${uid}`;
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
    const childRef = role === "parent"
      ? adminDb().doc(`students/${assertText(body.linkedStudentId, "Student")}`)
      : null;
    const childSnap = childRef ? await childRef.get() : null;
    if (role === "parent" && !childSnap?.exists) {
      throw new ApiError("Linked student not found.", 404);
    }
    linkedStudentId = childSnap?.id ?? "";
    linkedStudentName = String(childSnap?.data()?.name ?? "");

    sectionId = role === "parent"
      ? String(childSnap?.data()?.sectionId ?? "")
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

  const db = adminDb();
  const email = loginEmailFor(username);
  const usernameRef = db.doc(`usernames/${username}`);
  const existing = await usernameRef.get();
  if (existing.exists) throw new ApiError("That username is already taken.", 409);

  if (role === "student") {
    const studentRef = db.doc(`students/${sectionId}__${username}`);
    const studentSnap = await studentRef.get();
    if (studentSnap.exists) {
      throw new ApiError("That roll number already exists in this section.", 409);
    }
  }

  let userRecord: UserRecord;
  try {
    userRecord = await adminAuth().createUser({
      email,
      password,
      displayName: name,
      emailVerified: false,
      disabled: false,
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "auth/email-already-exists") {
      throw new ApiError("That username is already taken.", 409);
    }
    throw error;
  }

  const uid = userRecord.uid;
  const now = new Date();
  const profile: Record<string, unknown> = {
    uid,
    name,
    username,
    role,
    email,
    status: "active",
    mustChangePassword: false,
    createdAt: now,
    updatedAt: now,
  };
  if (collegeId) profile.collegeId = collegeId;
  if (collegeName) profile.collegeName = collegeName;
  if (branchId) profile.branchId = branchId;
  if (branchName) profile.branchName = branchName;
  if (classId) profile.classId = classId;
  if (sectionId) profile.sectionId = sectionId;
  if (sectionName) profile.sectionName = sectionName;
  if (linkedStudentId) profile.linkedStudentId = linkedStudentId;
  if (linkedStudentName) profile.linkedStudentName = linkedStudentName;
  if (rollNumber) profile.rollNumber = rollNumber;
  if (body.rollNumber && role === "cr") profile.rollNumber = String(body.rollNumber);
  if (batch) profile.batch = batch;

  try {
    await db.runTransaction(async (transaction) => {
      const claimed = await transaction.get(usernameRef);
      if (claimed.exists) throw new ApiError("That username is already taken.", 409);

      transaction.set(usernameRef, {
        uid,
        email,
        role,
        createdAt: now,
      });
      transaction.set(db.doc(`users/${uid}`), profile);
      // A recycled random number must not move the counter: skip the counter
      // write entirely so `next` stays at its exhausted value.
      if (usernameInfo && !usernameInfo.reused) {
        transaction.set(
          db.doc(`usernameCounters/${usernameInfo.prefix}`),
          counterUpdate(usernameInfo.prefix, usernameInfo.sequence),
          { merge: true },
        );
      }

      if (role === "hod") {
        transaction.update(db.doc(`branches/${branchId}`), {
          hodUid: uid,
          hodName: name,
          updatedAt: now,
        });
      }

      if (role === "tg") {
        for (const assignedSection of sectionIds) {
          transaction.set(db.doc(`tg_assignments/${assignmentId(assignedSection, uid)}`), {
            tgUid: uid,
            sectionId: assignedSection,
            collegeId,
            branchId,
            createdAt: now,
          });
          transaction.update(db.doc(`sections/${assignedSection}`), {
            tgUids: FieldValue.arrayUnion(uid),
            updatedAt: now,
          });
        }
      }

      if (role === "cr") {
        transaction.set(db.doc(`cr_assignments/${assignmentId(sectionId, uid)}`), {
          crUid: uid,
          sectionId,
          collegeId,
          branchId,
          createdAt: now,
        });
        transaction.update(db.doc(`sections/${sectionId}`), {
          crUids: FieldValue.arrayUnion(uid),
          updatedAt: now,
        });
      }

      if (role === "student") {
        const studentId = `${sectionId}__${username}`;
        transaction.set(db.doc(`students/${studentId}`), {
          name,
          rollNumber,
          username,
          sectionId,
          classId,
          branchId,
          collegeId,
          userId: uid,
          batch,
          status: "active",
          createdAt: now,
          updatedAt: now,
        });
        transaction.update(db.doc(`sections/${sectionId}`), {
          studentUids: FieldValue.arrayUnion(uid),
          studentCount: FieldValue.increment(1),
          ...(batch ? { batch } : {}),
          updatedAt: now,
        });
      }

      transaction.set(db.collection("activity_logs").doc(), {
        actorUid: caller.uid,
        actorName: caller.name,
        role: caller.role,
        action: `created ${role.toUpperCase()} account`,
        target: name,
        category: "user",
        collegeId: collegeId || caller.collegeId || "",
        branchId: branchId || caller.branchId || "",
        createdAt: now,
      });
    });
  } catch (error) {
    await Promise.allSettled([
      adminAuth().deleteUser(uid),
      usernameRef.delete(),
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
  const db = adminDb();
  const sectionsSnap = await db.collection("sections").where("tgUids", "array-contains", uid).get();
  const crUids = new Set<string>();
  sectionsSnap.docs.forEach((doc) => {
    (doc.data().crUids ?? []).forEach((crUid: string) => crUids.add(crUid));
  });
  return [...crUids];
}

// Helper function `setAccountStatus`.
async function setAccountStatus(uid: string, status: "active" | "inactive") {
  const db = adminDb();
  await adminAuth().updateUser(uid, { disabled: status === "inactive" }).catch(() => {});
  await db.doc(`users/${uid}`).update({ status, updatedAt: new Date() }).catch(() => {});
}

// Mutation helper: `deleteCrUser` performs a write/change.
async function deleteCrUser(crUid: string) {
  const db = adminDb();
  const snap = await db.doc(`users/${crUid}`).get();
  if (!snap.exists) return;
  const cr = snap.data() ?? {};
  const sectionId = String(cr.sectionId ?? "");
  const username = String(cr.username ?? "").toLowerCase();
  if (sectionId) {
    await db.doc(`sections/${sectionId}`).update({ crUids: FieldValue.arrayRemove(crUid), updatedAt: new Date() }).catch(() => {});
    await db.doc(`cr_assignments/${sectionId}__${crUid}`).delete().catch(() => {});
  }
  if (username) await db.doc(`usernames/${username}`).delete().catch(() => {});
  await db.doc(`users/${crUid}`).delete().catch(() => {});
  await adminAuth().deleteUser(crUid).catch(() => {});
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

  const db = adminDb();
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) throw new ApiError("Account not found.", 404);
  const target = { uid, ...snap.data() } as UserProfile;

  if (target.role === "hod") requireRole(caller, ["admin"]);
  else if (target.role === "tg") requireRole(caller, ["hod"]);
  else throw new ApiError("Username editing is only available for HOD and TG accounts.");
  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  const oldUsername = String(target.username ?? "").toLowerCase();
  const newUsername = username.toLowerCase();
  if (newUsername === oldUsername) return { ok: true, username: target.username };
  if (newUsername === "admin") throw new ApiError("That username is reserved.", 409);
  if ((await db.doc(`usernames/${newUsername}`).get()).exists) {
    throw new ApiError("That username is already taken.", 409);
  }

  const oldEmail = String(target.email ?? "");
  const domain = oldEmail.includes("@")
    ? oldEmail.slice(oldEmail.indexOf("@"))
    : `@${(process.env.LOGIN_EMAIL_DOMAIN ?? "sahu.invalid").trim().replace(/^@/, "")}`;
  const newEmail = `${username}${domain}`;

  try {
    const clash = await adminAuth().getUserByEmail(newEmail);
    if (clash.uid !== uid) throw new ApiError("That email is already in use.", 409);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
  }

  await adminAuth().updateUser(uid, { email: newEmail });
  await db.doc(`users/${uid}`).update({
    username,
    email: newEmail,
    updatedAt: new Date(),
  });

  const oldRef = db.doc(`usernames/${oldUsername}`);
  const oldSnap = await oldRef.get();
  const mapping = {
    ...(oldSnap.exists ? oldSnap.data() ?? {} : {}),
    uid,
    role: target.role,
    username,
    email: newEmail,
    usernameLower: newUsername,
  };
  await oldRef.delete().catch(() => undefined);
  await db.doc(`usernames/${newUsername}`).set(mapping);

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

  const db = adminDb();
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) throw new ApiError("Account not found.", 404);
  const target = { uid, ...snap.data() } as UserProfile;

  try {
    const clash = await adminAuth().getUserByEmail(email);
    if (clash.uid !== uid) throw new ApiError("That email is already in use.", 409);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
  }

  await adminAuth().updateUser(uid, { email });
  await db.doc(`users/${uid}`).update({ email, updatedAt: new Date() });
  const username = String(target.username ?? "").toLowerCase();
  if (username) {
    await db.doc(`usernames/${username}`).update({ email });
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

  const db = adminDb();
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) throw new ApiError("Account not found.", 404);
  const target = { uid, ...snap.data() } as UserProfile;

  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  if (caller.role === "tg") {
    const section = target.sectionId
      ? await db.doc(`sections/${target.sectionId}`).get()
      : null;
    if (!section?.exists || !(section.data()?.tgUids ?? []).includes(caller.uid)) {
      throw new ApiError("You do not manage this account's section.", 403);
    }
  }

  await adminAuth().updateUser(uid, { disabled: status === "inactive" });
  await db.doc(`users/${uid}`).update({
    status,
    updatedAt: new Date(),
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

  const db = adminDb();
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) throw new ApiError("Account not found.", 404);
  const target = { uid, ...snap.data() } as UserProfile;

  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  if (caller.role === "tg") {
    const section = target.sectionId
      ? await db.doc(`sections/${target.sectionId}`).get()
      : null;
    if (!section?.exists || !(section.data()?.tgUids ?? []).includes(caller.uid)) {
      throw new ApiError("You do not manage this account's section.", 403);
    }
  }

  await adminAuth().updateUser(uid, { password });
  await db.doc(`users/${uid}`).update({
    mustChangePassword: false,
    updatedAt: new Date(),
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

  const db = adminDb();
  const [sectionSnap, targetSnap] = await Promise.all([
    db.doc(`sections/${sectionId}`).get(),
    db.doc(`users/${uid}`).get(),
  ]);
  if (!sectionSnap.exists) throw new ApiError("Section not found.", 404);
  if (!targetSnap.exists) throw new ApiError("Account not found.", 404);

  const section = sectionSnap.data() ?? {};
  const target = { uid, ...targetSnap.data() } as UserProfile;

  if (type === "tg") {
    requireRole(caller, ["hod"]);
    if (target.role !== "tg") throw new ApiError("Select a TG account.");
    if (section.branchId !== caller.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
    if (target.branchId !== section.branchId) {
      throw new ApiError("That TG belongs to another branch.");
    }
  } else {
    requireRole(caller, ["hod", "tg"]);
    if (target.role !== "cr") throw new ApiError("Select a CR account.");
    if (caller.role === "tg" && !(section.tgUids ?? []).includes(caller.uid)) {
      throw new ApiError("That section is not assigned to you.", 403);
    }
    if (caller.role === "hod" && section.branchId !== caller.branchId) {
      throw new ApiError("That section is outside your branch.", 403);
    }
  }

  const id = assignmentId(sectionId, uid);
  const assignmentRef = db.doc(
    `${type === "tg" ? "tg_assignments" : "cr_assignments"}/${id}`,
  );

  if (action === "assign") {
    await db.runTransaction(async (transaction) => {
      transaction.set(assignmentRef, {
        [type === "tg" ? "tgUid" : "crUid"]: uid,
        sectionId,
        collegeId: section.collegeId,
        branchId: section.branchId,
        createdAt: new Date(),
      });
      transaction.update(db.doc(`sections/${sectionId}`), {
        [type === "tg" ? "tgUids" : "crUids"]: FieldValue.arrayUnion(uid),
        updatedAt: new Date(),
      });
      if (type === "cr" && !target.sectionId) {
        transaction.update(db.doc(`users/${uid}`), {
          sectionId,
          classId: section.classId,
          collegeId: section.collegeId,
          branchId: section.branchId,
        });
      }
    });
  } else {
    await db.runTransaction(async (transaction) => {
      transaction.delete(assignmentRef);
      transaction.update(db.doc(`sections/${sectionId}`), {
        [type === "tg" ? "tgUids" : "crUids"]: FieldValue.arrayRemove(uid),
        updatedAt: new Date(),
      });
    });
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: `${action === "assign" ? "assigned" : "unassigned"} ${type.toUpperCase()}`,
    target: `${target.name} · ${sectionId}`,
    collegeId: section.collegeId,
    branchId: section.branchId,
  });

  return { ok: true };
}

// Mutation helper: `deleteAccount` performs a write/change.
export async function deleteAccount(caller: UserProfile, body: Record<string, unknown>) {
  const uid = assertText(body.uid, "Account");
  if (uid === caller.uid) throw new ApiError("You cannot delete your own account.");
  // Hard lines: never remove safety/oversight — target a CR/HOD/TG/student you manage.
  const db = adminDb();
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) throw new ApiError("Account not found.", 404);
  const target = { uid, ...snap.data() } as UserProfile;

  if (!canManageTarget(caller, target)) {
    throw new ApiError("You do not have permission for this account.", 403);
  }

  // CR scoping for TG
  if (caller.role === "tg" && target.role === "cr") {
    const sectionId = target.sectionId;
    if (sectionId) {
      const section = await db.doc(`sections/${sectionId}`).get();
      if (!section.exists || !(section.data()?.tgUids ?? []).includes(caller.uid)) {
        throw new ApiError("You do not manage this account's section.", 403);
      }
    }
  }

  // Remove from section assignments
  const sectionId = target.sectionId;
  if (sectionId) {
    if (target.role === "cr") {
      await db.doc(`sections/${sectionId}`).update({ crUids: FieldValue.arrayRemove(uid), updatedAt: new Date() });
    }
  }
  // Delete assignment docs
  if (target.role === "cr" && sectionId) {
    await db.doc(`cr_assignments/${sectionId}__${uid}`).delete().catch(() => {});
  }

  // Cascade: TG removed -> its CRs in assigned sections are deleted too.
  let crUidsToDelete: string[] = [];
  if (target.role === "tg") {
    crUidsToDelete = await crsInSectionsOfTg(uid);
  }

  // Delete username + profile + auth user
  if (target.username) await db.doc(`usernames/${String(target.username).toLowerCase()}`).delete().catch(() => {});
  await db.doc(`users/${uid}`).delete();
  await adminAuth().deleteUser(uid).catch(() => {});

  // Remove TG from sections' tgUids
  if (target.role === "tg") {
    const sectionsSnap = await db.collection("sections").where("tgUids", "array-contains", uid).get();
    for (const secDoc of sectionsSnap.docs) {
      await secDoc.ref.update({ tgUids: FieldValue.arrayRemove(uid), updatedAt: new Date() }).catch(() => {});
    }
    // delete `tg_assignments` for this TG
    const tgAssign = await db.collection("tg_assignments").where("tgUid", "==", uid).get();
    for (const a of tgAssign.docs) await a.ref.delete().catch(() => {});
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
