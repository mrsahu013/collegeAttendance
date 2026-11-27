// lib/server/accounts.js
// Server-only hierarchy logic: admin -> HOD -> TG -> CR.
//
// Classes live in classes/{classId}. A class can exist before its CR account:
// the HOD creates it, adds students, assigns a TG, and the TG creates the CR.
// Legacy CRs (created before classes existed) use classId === their uid, so
// their existing students/attendance stay where they are.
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

const sectionName = (section) => (section ? `Section ${section}` : "Class");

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

async function readUserProfile(db, uid) {
  const snap = await db.ref(`users/${uid}`).get();
  return snap.exists() ? snap.val() : null;
}

async function readClassDoc(db, classId) {
  const snap = await db.ref(`classes/${classId}`).get();
  return snap.exists() ? snap.val() : null;
}

// Build a class record from a legacy CR profile (classId === crUid).
function classDocFromProfile(classId, profile) {
  const section = profile.section || "";
  return {
    classId,
    deptKey:
      profile.deptKey ||
      deptKeyFor(profile.collegeName || "", profile.branch || ""),
    collegeName: profile.collegeName || "",
    branch: profile.branch || "",
    section,
    name: sectionName(section),
    semester: clampSemester(profile.semester),
    tgUid: profile.tgUid || null,
    tgName: profile.tgName || "Unassigned",
    crUid: classId,
    crName: profile.crName || "",
    crRollNumber: profile.crRollNumber || "",
    crUsername: profile.username || "",
    crLoginEmail: profile.loginEmail || profile.email || "",
    createdBy: profile.createdBy || null,
    createdAt: profile.createdAt || Date.now(),
    migratedFromUser: true,
  };
}

// Return classes/{classId}, creating it from a legacy CR profile if needed.
async function ensureClassDoc(db, classId) {
  const existing = await readClassDoc(db, classId);
  if (existing) return existing;

  const profile = await readUserProfile(db, classId);
  if (!profile) return null;

  const doc = classDocFromProfile(classId, profile);
  await db.ref(`classes/${classId}`).set(doc);
  await db.ref(`users/${classId}/classId`).set(classId).catch(() => {});
  return doc;
}

export async function createAccount(caller, body) {
  const role = body?.role;
  if (!["hod", "tg", "cr"].includes(role)) fail("Unknown account role.");

  if (role === "hod" && caller.role !== "admin")
    fail("Only the admin can create a HOD.", 403);
  if (role === "tg" && !["admin", "hod"].includes(caller.role))
    fail("Only a HOD can create a TG.", 403);
  if (role === "cr" && caller.role !== "tg")
    fail("Only a Teacher Guardian can create a CR.", 403);

  const name = validText(body.name, role === "cr" ? "CR name" : "Name", 80);
  const { username, password } = validCredentials(body);

  const { auth, db } = getFirebaseAdmin();

  let deptKey = "";
  let collegeName = "";
  let branch = "";

  if (role === "hod") {
    collegeName = validText(body.collegeName, "College name", 100);
    branch = validText(body.branch, "Branch", 60);
    deptKey = deptKeyFor(collegeName, branch);
  } else if (caller.role === "hod" || caller.role === "tg") {
    deptKey = caller.staff.deptKey;
    collegeName = caller.staff.collegeName || "";
    branch = caller.staff.branch || "";
  } else if (body.deptKey) {
    deptKey = validText(body.deptKey, "Department key", 200);
    collegeName = clean(body.collegeName);
    branch = clean(body.branch);
  }

  if (role !== "cr" && !deptKey) fail("Department could not be determined.");

  // ---------- CR account for one existing class ----------
  let classDoc = null;
  let classId = "";
  let crName = "";
  let crRollNumber = "";
  let section = "";
  let tgUid = null;
  let tgName = "";
  let semester = clampSemester(body.semester);

  if (role === "cr") {
    classId = clean(body.classId);
    if (!classId) fail("Choose the class this CR belongs to.");

    classDoc = await ensureClassDoc(db, classId);
    if (!classDoc) fail("Class not found.", 404);
    if (classDoc.tgUid !== caller.uid)
      fail("This class is not assigned to you.", 403);
    if (classDoc.deptKey !== caller.staff.deptKey)
      fail("This class is not in your department.", 403);
    if (classDoc.crUid)
      fail("This class already has a CR account. Remove it first.", 409);

    section = validText(classDoc.section, "Section", 30);
    deptKey = classDoc.deptKey;
    collegeName = classDoc.collegeName || caller.staff.collegeName || "";
    branch = classDoc.branch || caller.staff.branch || "";
    crName = validText(body.crName || body.name, "CR name", 100);
    crRollNumber = clean(body.crRollNumber);
    if (!crRollNumber) fail("CR roll number is required.");
    if (crRollNumber.length > 30) fail("CR roll number is too long.");
    tgUid = caller.uid;
    tgName = classDoc.tgName || caller.staff.name;
    if (!body.semester) semester = clampSemester(classDoc.semester);
  }

  if (!deptKey) fail("Department could not be determined.");
  if (await usernameTaken(db, auth, username))
    fail("That username is already taken.", 409);

  let userRecord;
  try {
    userRecord = await auth.createUser({
      email: loginEmailFor(username),
      password,
      displayName: role === "cr" ? crName : name,
      emailVerified: false,
    });
  } catch (err) {
    if (err?.code === "auth/email-already-exists")
      fail("That username is already taken.", 409);
    throw err;
  }

  const uid = userRecord.uid;
  const loginEmail = loginEmailFor(username);
  let claimed = false;

  try {
    claimed = await claimUsername(db, username, uid, role);
    if (!claimed) {
      fail("That username is already taken.", 409);
    }

    if (role === "cr") {
      const profile = {
        crName,
        crRollNumber,
        collegeName,
        branch,
        section,
        semester,
        tgName: tgName || "Unassigned",
        email: loginEmail,
        username,
        loginEmail,
        uid,
        deptKey,
        classKey: classKeyFor(deptKey, section),
        classId,
        createdBy: caller.uid,
        createdAt: Date.now(),
      };
      if (tgUid) profile.tgUid = tgUid;

      const updates = {
        [`users/${uid}`]: profile,
        [`classes/${classId}/crUid`]: uid,
        [`classes/${classId}/crName`]: crName,
        [`classes/${classId}/crRollNumber`]: crRollNumber,
        [`classes/${classId}/crUsername`]: username,
        [`classes/${classId}/crLoginEmail`]: loginEmail,
        [`deptClasses/${deptKey}/${classId}`]: true,
      };
      if (tgUid) updates[`tgClasses/${tgUid}/${classId}`] = true;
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

    return { uid, role, username, loginEmail, classId: classId || null };
  } catch (err) {
    await Promise.allSettled([
      auth.deleteUser(uid),
      claimed
        ? db.ref(`usernames/${username}`).remove()
        : Promise.resolve(),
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
    // Deleting a CR removes the login only. The class, roster and attendance
    // belong to the class and stay in place.
    const p = target.profile || {};
    const classId = p.classId || uid;
    const classDoc = await readClassDoc(db, classId);

    if (classDoc) {
      updates[`classes/${classId}/crUid`] = null;
      updates[`classes/${classId}/crName`] = null;
      updates[`classes/${classId}/crRollNumber`] = null;
      updates[`classes/${classId}/crUsername`] = null;
      updates[`classes/${classId}/crLoginEmail`] = null;
    } else {
      // Legacy class: keep the roster by creating a detached class record.
      const detached = {
        ...classDocFromProfile(classId, p),
        crUid: null,
        crName: null,
        crRollNumber: null,
        crUsername: null,
        crLoginEmail: null,
      };
      updates[`classes/${classId}`] = detached;
      if (detached.deptKey)
        updates[`deptClasses/${detached.deptKey}/${classId}`] = true;
      if (detached.tgUid)
        updates[`tgClasses/${detached.tgUid}/${classId}`] = true;
    }

    updates[`users/${uid}`] = null;
    updates[`deletionRequests/${uid}`] = null;
    if (p.userId) updates[`userIds/${p.userId}`] = null;
    if (p.username) updates[`usernames/${p.username}`] = null;
  }

  await db.ref().update(updates);
  await auth.deleteUser(uid).catch((err) => {
    if (err?.code !== "auth/user-not-found") console.error(err);
  });
  return { ok: true };
}

// ---------- Classes ----------

export async function createClass(caller, body) {
  if (!["admin", "hod"].includes(caller.role))
    fail("Only a HOD or the admin can create a class.", 403);

  const section = validText(body.section, "Section", 30);
  const name = clean(body.name).slice(0, 100) || sectionName(section);
  const semester = clampSemester(body.semester);

  const { db } = getFirebaseAdmin();

  let deptKey = "";
  let collegeName = "";
  let branch = "";

  if (caller.role === "hod") {
    deptKey = caller.staff.deptKey;
    collegeName = caller.staff.collegeName || "";
    branch = caller.staff.branch || "";
  } else if (body.deptKey) {
    deptKey = validText(body.deptKey, "Department key", 200);
    collegeName = clean(body.collegeName);
    branch = clean(body.branch);
  } else {
    collegeName = validText(body.collegeName, "College name", 100);
    branch = validText(body.branch, "Branch", 60);
    deptKey = deptKeyFor(collegeName, branch);
  }

  if (!deptKey) fail("Department could not be determined.");

  let tgUid = null;
  let tgName = "Unassigned";
  if (body.tgUid) {
    const tg = await readTg(db, clean(body.tgUid), deptKey);
    tgUid = clean(body.tgUid);
    tgName = tg.name;
  }

  const classId = db.ref("classes").push().key;
  if (!classId) fail("Could not create the class. Try again.", 500);

  const doc = {
    classId,
    name,
    section,
    semester,
    deptKey,
    collegeName,
    branch,
    tgUid,
    tgName,
    crUid: null,
    createdBy: caller.uid,
    createdAt: Date.now(),
  };

  const updates = {
    [`classes/${classId}`]: doc,
    [`deptClasses/${deptKey}/${classId}`]: true,
  };
  if (tgUid) updates[`tgClasses/${tgUid}/${classId}`] = true;

  await db.ref().update(updates);
  return { ok: true, classId };
}

export async function deleteClass(caller, body) {
  if (!["admin", "hod"].includes(caller.role))
    fail("Only a HOD or the admin can delete a class.", 403);

  const classId = clean(body.classId || body.crUid);
  if (!classId) fail("Class id is required.");

  const { auth, db } = getFirebaseAdmin();
  const doc = await ensureClassDoc(db, classId);
  if (!doc) fail("Class not found.", 404);

  if (caller.role === "hod" && doc.deptKey !== caller.staff.deptKey)
    fail("This class is not in your department.", 403);

  const updates = {
    [`classes/${classId}`]: null,
    [`students/${classId}`]: null,
    [`attendance/${classId}`]: null,
    [`deptClasses/${doc.deptKey}/${classId}`]: null,
  };
  if (doc.tgUid) updates[`tgClasses/${doc.tgUid}/${classId}`] = null;

  const crUid = doc.crUid || "";
  if (crUid) {
    const profile = await readUserProfile(db, crUid);
    updates[`users/${crUid}`] = null;
    updates[`deletionRequests/${crUid}`] = null;
    if (profile?.userId) updates[`userIds/${profile.userId}`] = null;
    if (profile?.username) updates[`usernames/${profile.username}`] = null;
  }

  await db.ref().update(updates);
  if (crUid) {
    await auth.deleteUser(crUid).catch((err) => {
      if (err?.code !== "auth/user-not-found") console.error(err);
    });
  }
  return { ok: true };
}

export async function assignClass(caller, body) {
  if (!["admin", "hod"].includes(caller.role))
    fail("Only a HOD or the admin can assign a class.", 403);

  const classId = clean(body.classId || body.crUid);
  if (!classId) fail("Class id is required.");

  const { db } = getFirebaseAdmin();
  const doc = await ensureClassDoc(db, classId);
  if (!doc) fail("Class not found.", 404);

  if (caller.role === "hod" && doc.deptKey !== caller.staff.deptKey)
    fail("This class is not in your department.", 403);

  let newTgUid = doc.tgUid || null;
  let newTgName = doc.tgName || "Unassigned";

  if ("tgUid" in body) {
    if (body.tgUid) {
      const tg = await readTg(db, clean(body.tgUid), doc.deptKey);
      newTgUid = clean(body.tgUid);
      newTgName = tg.name;
    } else {
      newTgUid = null;
      newTgName = "Unassigned";
    }
  }

  const oldTg = doc.tgUid || null;
  const updates = {
    [`classes/${classId}/tgUid`]: newTgUid,
    [`classes/${classId}/tgName`]: newTgName,
  };
  if (doc.crUid) {
    updates[`users/${doc.crUid}/tgUid`] = newTgUid;
    updates[`users/${doc.crUid}/tgName`] = newTgName;
  }
  if (oldTg && oldTg !== newTgUid)
    updates[`tgClasses/${oldTg}/${classId}`] = null;
  if (newTgUid) updates[`tgClasses/${newTgUid}/${classId}`] = true;

  await db.ref().update(updates);
  return { ok: true, classId, tgUid: newTgUid };
}

export async function backfillDepartments(caller, body) {
  if (caller.role !== "admin")
    fail("Only the admin can rebuild departments.", 403);

  const { db } = getFirebaseAdmin();
  const [usersSnap, classesSnap] = await Promise.all([
    db.ref("users").get(),
    db.ref("classes").get(),
  ]);
  const users = usersSnap.exists() ? usersSnap.val() : {};
  const classes = classesSnap.exists() ? classesSnap.val() : {};
  const force = body?.force === true;
  const updates = {};
  let updated = 0;
  let createdClasses = 0;

  Object.entries(users).forEach(([uid, profile]) => {
    if (!profile || typeof profile !== "object") return;
    const computed = deptKeyFor(profile.collegeName, profile.branch);
    const oldDept = profile.deptKey || "";
    const newDept = force || !oldDept ? computed : oldDept;
    const classId = profile.classId || uid;
    const newClass = classKeyFor(newDept, profile.section || "");
    const classDoc = classes[classId];

    if (
      profile.deptKey !== newDept ||
      profile.classKey !== newClass ||
      profile.classId !== classId
    ) {
      updates[`users/${uid}/deptKey`] = newDept;
      updates[`users/${uid}/classKey`] = newClass;
      updates[`users/${uid}/classId`] = classId;
      updated += 1;
    }

    if (!classDoc) {
      // Legacy CR account: expose it as a class without moving its data.
      updates[`classes/${classId}`] = {
        ...classDocFromProfile(classId, { ...profile, deptKey: newDept }),
      };
      createdClasses += 1;
    }

    if (oldDept && oldDept !== newDept)
      updates[`deptClasses/${oldDept}/${classId}`] = null;
    updates[`deptClasses/${newDept}/${classId}`] = true;
    if (profile.tgUid) updates[`tgClasses/${profile.tgUid}/${classId}`] = true;
  });

  // Keep classes that have no CR (new model) indexed and scoped too. A partial
  // class record can miss college/branch, so fall back to its CR profile or a
  // legacy users/{classId} profile before slugging empty values.
  Object.entries(classes).forEach(([classId, doc]) => {
    if (!doc || typeof doc !== "object") return;
    const linked =
      (doc.crUid && users[doc.crUid]) || users[classId] || null;
    const collegeName = doc.collegeName || linked?.collegeName || "";
    const branch = doc.branch || linked?.branch || "";
    if (!doc.deptKey && !collegeName && !branch) return;
    const deptKey =
      doc.deptKey || deptKeyFor(collegeName, branch);
    if (!deptKey) return;
    if (doc.deptKey !== deptKey) {
      updates[`classes/${classId}/deptKey`] = deptKey;
      updated += 1;
    }
    updates[`deptClasses/${deptKey}/${classId}`] = true;
    if (doc.tgUid) updates[`tgClasses/${doc.tgUid}/${classId}`] = true;
  });

  if (Object.keys(updates).length) await db.ref().update(updates);
  return {
    ok: true,
    total: Object.keys(users).length,
    classes: Object.keys(classes).length,
    createdClasses,
    updated,
    force,
  };
}
