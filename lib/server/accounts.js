// lib/server/accounts.js
// Server-only hierarchy logic: admin -> HOD -> TG -> CR.
import { getFirebaseAdmin } from "./adminApp";
import {
  USERNAME_RE,
  normalizeUsername,
  loginEmailFor,
  deptKeyFor,
  classKeyFor,
} from "@/lib/roles";

const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });

const clean = (v) => String(v ?? "").trim();

const validText = (v, label, max = 100) => {
  const s = clean(v);
  if (!s) fail(`${label} is required.`);
  if (s.length > max) fail(`${label} is too long (max ${max}).`);
  return s;
};

const validCredentials = (body) => {
  const username = normalizeUsername(body.username);
  if (!USERNAME_RE.test(username)) {
    fail(
      "Username must be 3-30 characters: letters, numbers, dot, dash or underscore.",
    );
  }
  const password = String(body.password ?? "");
  if (password.length < 6) fail("Password must be at least 6 characters.");
  if (password.length > 128) fail("Password is too long.");
  return { username, password };
};

const clampSemester = (v) => {
  const n = Number(v);
  return n >= 1 && n <= 8 ? n : 1;
};

async function usernameTaken(db, auth, username) {
  const snap = await db.ref(`usernames/${username}`).get();
  if (snap.exists()) return true;
  const email = loginEmailFor(username);
  const exists = await auth
    .getUserByEmail(email)
    .then(() => true)
    .catch((err) => {
      if (err?.code === "auth/user-not-found") return false;
      throw err;
    });
  return exists;
}

async function claimUsername(db, username, uid, role) {
  const result = await db
    .ref(`usernames/${username}`)
    .transaction((current) =>
      current === null ? { uid, role, createdAt: Date.now() } : undefined,
    );
  return result.committed;
}

async function readTg(db, uid, deptKey) {
  const snap = await db.ref(`staff/${uid}`).get();
  if (!snap.exists()) fail("The selected TG was not found.");
  const tg = snap.val();
  if (tg.role !== "tg" || tg.active === false)
    fail("The selected TG is not active.");
  if (deptKey && tg.deptKey !== deptKey)
    fail("The selected TG belongs to another department.");
  return tg;
}

export async function createAccount(caller, body) {
  const role = body?.role;
  if (!["hod", "tg", "cr"].includes(role)) fail("Unknown account role.");

  if (role === "hod" && caller.role !== "admin")
    fail("Only the admin can create a HOD.", 403);
  if (role === "tg" && !["admin", "hod"].includes(caller.role))
    fail("Only a HOD can create a TG.", 403);
  if (role === "cr" && !["admin", "hod", "tg"].includes(caller.role))
    fail("You cannot create a CR account.", 403);

  const name = validText(body.name, role === "cr" ? "CR name" : "Name", 80);
  const { username, password } = validCredentials(body);

  const { auth, db } = getFirebaseAdmin();

  let deptKey = "";
  let collegeName = "";
  let branch = "";

  // An admin creating a CR can give only a TG; take the department from that TG.
  let derivedFromTg = null;
  if (
    role === "cr" &&
    caller.role === "admin" &&
    body.tgUid &&
    !body.deptKey &&
    !body.collegeName
  ) {
    derivedFromTg = await readTg(db, clean(body.tgUid), "");
  }

  if (role === "hod") {
    collegeName = validText(body.collegeName, "College name", 100);
    branch = validText(body.branch, "Branch", 60);
    deptKey = deptKeyFor(collegeName, branch);
  } else if (caller.role === "hod" || caller.role === "tg") {
    deptKey = caller.staff.deptKey;
    collegeName = caller.staff.collegeName || "";
    branch = caller.staff.branch || "";
  } else if (derivedFromTg) {
    deptKey = derivedFromTg.deptKey;
    collegeName = derivedFromTg.collegeName || "";
    branch = derivedFromTg.branch || "";
  } else if (body.deptKey) {
    deptKey = validText(body.deptKey, "Department key", 200);
    collegeName = clean(body.collegeName);
    branch = clean(body.branch);
  } else {
    collegeName = validText(body.collegeName, "College name", 100);
    branch = validText(body.branch, "Branch", 60);
    deptKey = deptKeyFor(collegeName, branch);
  }

  // CR-specific fields
  let crName = "";
  let crRollNumber = "";
  let section = "";
  let tgUid = null;
  let tgName = "";

  if (role === "cr") {
    crName = validText(body.crName, "CR name", 100);
    crRollNumber = clean(body.crRollNumber);
    if (!crRollNumber) fail("CR roll number is required.");
    if (crRollNumber.length > 30) fail("CR roll number is too long.");
    section = validText(body.section, "Section", 30);

    if (caller.role === "tg") {
      tgUid = caller.uid;
      tgName = caller.staff.name;
    } else if (body.tgUid) {
      const tg = derivedFromTg || (await readTg(db, clean(body.tgUid), deptKey));
      if (tg.deptKey !== deptKey)
        fail("The selected TG belongs to another department.");
      tgUid = clean(body.tgUid);
      tgName = tg.name;
    }
  }

  if (!deptKey) fail("Department could not be determined.");
  if (await usernameTaken(db, auth, username))
    fail("That username is already taken.", 409);

  let userRecord;
  try {
    userRecord = await auth.createUser({
      email: loginEmailFor(username),
      password,
      displayName: name,
      emailVerified: false,
    });
  } catch (err) {
    if (err?.code === "auth/email-already-exists")
      fail("That username is already taken.", 409);
    throw err;
  }

  const uid = userRecord.uid;
  const loginEmail = loginEmailFor(username);

  try {
    if (!(await claimUsername(db, username, uid, role))) {
      fail("That username is already taken.", 409);
    }

    if (role === "cr") {
      const profile = {
        crName,
        crRollNumber,
        collegeName,
        branch,
        section,
        semester: clampSemester(body.semester),
        tgName: tgName || "Unassigned",
        email: loginEmail,
        username,
        loginEmail,
        uid,
        deptKey,
        classKey: classKeyFor(deptKey, section),
        createdBy: caller.uid,
        createdAt: Date.now(),
      };
      if (tgUid) profile.tgUid = tgUid;

      const updates = {
        [`users/${uid}`]: profile,
        [`deptClasses/${deptKey}/${uid}`]: true,
      };
      if (tgUid) updates[`tgClasses/${tgUid}/${uid}`] = true;
      await db.ref().update(updates);
    } else {
      const staff = {
        role,
        name,
        username,
        loginEmail,
        deptKey,
        collegeName,
        branch,
        active: true,
        createdBy: caller.uid,
        createdAt: Date.now(),
      };
      await db.ref().update({
        [`staff/${uid}`]: staff,
        [`deptStaff/${deptKey}/${uid}`]: true,
      });
    }

    return { uid, role, username, loginEmail };
  } catch (err) {
    await Promise.allSettled([
      auth.deleteUser(uid),
      db.ref(`usernames/${username}`).remove(),
    ]);
    throw err;
  }
}

async function loadTarget(db, uid) {
  const [staffSnap, userSnap] = await Promise.all([
    db.ref(`staff/${uid}`).get(),
    db.ref(`users/${uid}`).get(),
  ]);
  const staff = staffSnap.exists() ? staffSnap.val() : null;
  const profile = userSnap.exists() ? userSnap.val() : null;
  if (!staff && !profile) fail("Account not found.", 404);
  return { staff, profile, role: staff?.role || "cr" };
}

function assertCanManage(caller, target) {
  if (caller.role === "admin") return;
  if (target.role === "cr") {
    const ok =
      caller.role === "hod"
        ? target.profile?.deptKey === caller.staff.deptKey
        : caller.role === "tg" && target.profile?.tgUid === caller.uid;
    if (!ok) fail("You do not manage this CR.", 403);
    return;
  }
  if (target.role === "tg") {
    if (caller.role !== "hod" || target.staff.deptKey !== caller.staff.deptKey)
      fail("You do not manage this TG.", 403);
    return;
  }
  fail("You cannot manage this account.", 403);
}

export async function updateAccount(caller, body) {
  const uid = clean(body.uid);
  if (!uid) fail("Account id is required.");
  if (caller.role === "admin" && uid === caller.uid)
    fail("The admin account cannot be changed here.");

  const { auth, db } = getFirebaseAdmin();
  const target = await loadTarget(db, uid);
  assertCanManage(caller, target);

  const action = body.action;
  if (action === "password") {
    const password = String(body.password ?? "");
    if (password.length < 6) fail("Password must be at least 6 characters.");
    if (password.length > 128) fail("Password is too long.");
    await auth.updateUser(uid, { password });
    return { ok: true };
  }

  if (action === "active") {
    const active = body.active !== false;
    await auth.updateUser(uid, { disabled: !active });
    if (target.staff) {
      await db.ref(`staff/${uid}/active`).set(active);
    } else {
      await db.ref(`users/${uid}/disabled`).set(!active);
    }
    return { ok: true };
  }

  fail("Unknown action.");
}

export async function deleteAccount(caller, body) {
  const uid = clean(body.uid);
  if (!uid) fail("Account id is required.");
  if (uid === caller.uid && caller.role !== "admin")
    fail("You cannot delete your own account here.", 403);

  const { auth, db } = getFirebaseAdmin();
  const target = await loadTarget(db, uid);
  assertCanManage(caller, target);

  const updates = {};
  if (target.staff) {
    const staff = target.staff;
    if (staff.role === "hod") {
      const [classes, staffList] = await Promise.all([
        db.ref(`deptClasses/${staff.deptKey}`).get(),
        db.ref(`deptStaff/${staff.deptKey}`).get(),
      ]);
      if (classes.exists() && Object.keys(classes.val() || {}).length)
        fail("This department still has classes. Move or delete them first.", 409);
      const others = Object.keys(staffList.val() || {}).filter(
        (id) => id !== uid,
      );
      if (others.length)
        fail("This department still has TGs. Delete them first.", 409);
    }
    if (staff.role === "tg") {
      const classes = await db.ref(`tgClasses/${uid}`).get();
      if (classes.exists() && Object.keys(classes.val() || {}).length)
        fail("This TG still has classes. Reassign them first.", 409);
    }
    updates[`staff/${uid}`] = null;
    updates[`deptStaff/${staff.deptKey}/${uid}`] = null;
    if (staff.username) updates[`usernames/${staff.username}`] = null;
  } else {
    const p = target.profile || {};
    updates[`users/${uid}`] = null;
    updates[`students/${uid}`] = null;
    updates[`attendance/${uid}`] = null;
    updates[`deletionRequests/${uid}`] = null;
    if (p.userId) updates[`userIds/${p.userId}`] = null;
    if (p.username) updates[`usernames/${p.username}`] = null;
    if (p.deptKey) updates[`deptClasses/${p.deptKey}/${uid}`] = null;
    if (p.tgUid) updates[`tgClasses/${p.tgUid}/${uid}`] = null;
  }

  await db.ref().update(updates);
  await auth.deleteUser(uid).catch((err) => {
    if (err?.code !== "auth/user-not-found") console.error(err);
  });
  return { ok: true };
}

export async function assignClass(caller, body) {
  if (!["admin", "hod"].includes(caller.role))
    fail("Only a HOD or the admin can assign a class.", 403);

  const crUid = clean(body.crUid);
  if (!crUid) fail("Class id is required.");

  const { db } = getFirebaseAdmin();
  const snap = await db.ref(`users/${crUid}`).get();
  if (!snap.exists()) fail("Class not found.", 404);
  const profile = snap.val();

  if (
    caller.role === "hod" &&
    profile.deptKey !== caller.staff.deptKey
  )
    fail("This class is not in your department.", 403);

  let newDept = profile.deptKey;
  let collegeName = profile.collegeName || "";
  let branch = profile.branch || "";

  if (caller.role === "admin" && (body.collegeName || body.branch || body.deptKey)) {
    if (body.deptKey) {
      newDept = clean(body.deptKey);
    } else {
      collegeName = validText(body.collegeName, "College name", 100);
      branch = validText(body.branch, "Branch", 60);
      newDept = deptKeyFor(collegeName, branch);
    }
    if (body.collegeName) collegeName = clean(body.collegeName);
    if (body.branch) branch = clean(body.branch);
  }

  if (!newDept) fail("Department could not be determined.");
  if (!profile.section) fail("This class has no section saved.");

  let newTgUid = profile.tgUid || null;
  let newTgName = profile.tgName || "Unassigned";

  if ("tgUid" in body) {
    if (body.tgUid) {
      const tg = await readTg(db, clean(body.tgUid), newDept);
      newTgUid = clean(body.tgUid);
      newTgName = tg.name;
    } else {
      newTgUid = null;
      newTgName = "Unassigned";
    }
  }

  const oldDept = profile.deptKey;
  const oldTg = profile.tgUid || null;
  const updates = {
    [`users/${crUid}/deptKey`]: newDept,
    [`users/${crUid}/classKey`]: classKeyFor(newDept, profile.section),
    [`users/${crUid}/tgName`]: newTgName,
    [`users/${crUid}/tgUid`]: newTgUid,
    [`deptClasses/${newDept}/${crUid}`]: true,
  };
  if (collegeName !== profile.collegeName)
    updates[`users/${crUid}/collegeName`] = collegeName;
  if (branch !== profile.branch) updates[`users/${crUid}/branch`] = branch;
  if (oldDept && oldDept !== newDept)
    updates[`deptClasses/${oldDept}/${crUid}`] = null;
  if (oldTg && oldTg !== newTgUid)
    updates[`tgClasses/${oldTg}/${crUid}`] = null;
  if (newTgUid) updates[`tgClasses/${newTgUid}/${crUid}`] = true;

  await db.ref().update(updates);
  return { ok: true, deptKey: newDept, tgUid: newTgUid };
}

export async function backfillDepartments(caller, body) {
  if (caller.role !== "admin")
    fail("Only the admin can rebuild departments.", 403);

  const { db } = getFirebaseAdmin();
  const snap = await db.ref("users").get();
  const users = snap.exists() ? snap.val() : {};
  const force = body?.force === true;
  const updates = {};
  let updated = 0;

  Object.entries(users).forEach(([uid, profile]) => {
    if (!profile || typeof profile !== "object") return;
    const computed = deptKeyFor(profile.collegeName, profile.branch);
    const oldDept = profile.deptKey || "";
    const newDept = force || !oldDept ? computed : oldDept;
    const newClass = classKeyFor(newDept, profile.section || "");

    if (
      profile.deptKey !== newDept ||
      profile.classKey !== newClass
    ) {
      updates[`users/${uid}/deptKey`] = newDept;
      updates[`users/${uid}/classKey`] = newClass;
      updated += 1;
    }
    if (oldDept && oldDept !== newDept)
      updates[`deptClasses/${oldDept}/${uid}`] = null;
    updates[`deptClasses/${newDept}/${uid}`] = true;
    if (profile.tgUid) updates[`tgClasses/${profile.tgUid}/${uid}`] = true;
  });

  if (Object.keys(updates).length) await db.ref().update(updates);
  return { ok: true, total: Object.keys(users).length, updated, force };
}
