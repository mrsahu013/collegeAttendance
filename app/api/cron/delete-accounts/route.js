// app/api/cron/delete-accounts/route.js
// Runs once a day (see vercel.json). Deletes every account whose owner asked for deletion
// at least 7 days ago and has not logged in since.
import { NextResponse } from "next/server";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getDatabase } from "firebase-admin/database";
import { DELETE_AFTER_DAYS, DAY_MS } from "@/lib/accountDeletion";
import { deptKeyFor } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// A login/token refresh this soon after the request is ignored (the request itself
// signs the person out, and a token can refresh a few seconds before that).
const ACTIVITY_MARGIN_MS = 10 * 60 * 1000;

function getAdminApp() {
  if (getApps().length) return getApps()[0];

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing.");

  return initializeApp({
    credential: cert(JSON.parse(raw)),
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  });
}

// Returns 'deleted' or 'cancelled'
async function processOne(uid, req, requestedAt) {
  const db = getDatabase();
  const auth = getAuth();
  const adminEmail = (
    process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL || ""
  ).toLowerCase();

  let userRecord = null;
  try {
    userRecord = await auth.getUser(uid);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw err;
  }

  if (userRecord) {
    // The admin account is never deleted this way
    if (adminEmail && (userRecord.email || "").toLowerCase() === adminEmail) {
      await db.ref(`deletionRequests/${uid}`).remove();
      return "cancelled";
    }

    // The person came back after asking: keep the account
    const meta = userRecord.metadata || {};
    const lastActive = Math.max(
      Date.parse(meta.lastSignInTime || "") || 0,
      Date.parse(meta.lastRefreshTime || "") || 0,
    );
    if (lastActive > requestedAt + ACTIVITY_MARGIN_MS) {
      await db.ref(`deletionRequests/${uid}`).remove();
      return "cancelled";
    }
  }

  const email = userRecord?.email || req?.email || "";

  const [profileSnap, staffSnap] = await Promise.all([
    db.ref(`users/${uid}`).get(),
    db.ref(`staff/${uid}`).get(),
  ]);
  const profile = profileSnap.exists() ? profileSnap.val() : null;
  const staff = staffSnap.exists() ? staffSnap.val() : null;
  const userId = profile?.userId || null;

  const updates = {
    [`users/${uid}`]: null,
    [`deletionRequests/${uid}`]: null,
    [`staff/${uid}`]: null,
  };
  if (userId) updates[`userIds/${userId}`] = null;

  if (staff) {
    if (staff.deptKey) updates[`deptStaff/${staff.deptKey}/${uid}`] = null;
    if (staff.username) updates[`usernames/${staff.username}`] = null;

    // A TG's classes stay in place, but must not point at a deleted account.
    if (staff.role === "tg") {
      const owned = await db
        .ref("classes")
        .orderByChild("tgUid")
        .equalTo(uid)
        .get();
      owned.forEach((child) => {
        updates[`classes/${child.key}/tgUid`] = null;
        updates[`classes/${child.key}/tgName`] = "Unassigned";
        updates[`tgClasses/${uid}/${child.key}`] = null;
      });
    }
  }

  // A CR login can be removed without deleting the class, its roster or its
  // attendance. Legacy CRs (classId === uid) get a detached class record so
  // their existing data stays reachable.
  if (!staff && profile) {
    const classId = profile.classId || uid;
    const deptKey =
      profile.deptKey ||
      deptKeyFor(profile.collegeName || "", profile.branch || "");
    const section = profile.section || "";

    if (profile.username) updates[`usernames/${profile.username}`] = null;
    if (deptKey) updates[`deptClasses/${deptKey}/${classId}`] = true;
    if (profile.tgUid) updates[`tgClasses/${profile.tgUid}/${classId}`] = true;

    const classSnap = await db.ref(`classes/${classId}`).get();
    if (classSnap.exists()) {
      updates[`classes/${classId}/crUid`] = null;
      updates[`classes/${classId}/crName`] = null;
      updates[`classes/${classId}/crRollNumber`] = null;
      updates[`classes/${classId}/crUsername`] = null;
      updates[`classes/${classId}/crLoginEmail`] = null;
    } else {
      updates[`classes/${classId}`] = {
        classId,
        deptKey,
        collegeName: profile.collegeName || "",
        branch: profile.branch || "",
        section,
        name: section ? `Section ${section}` : "Class",
        semester: Number(profile.semester) || 1,
        tgUid: profile.tgUid || null,
        tgName: profile.tgName || "Unassigned",
        crUid: null,
        createdBy: profile.createdBy || null,
        createdAt: profile.createdAt || Date.now(),
        migratedFromUser: true,
      };
      if (deptKey) updates[`deptClasses/${deptKey}/${classId}`] = true;
    }
  }

  // Contact messages sent with this email address
  if (email) {
    const msgs = await db
      .ref("messages")
      .orderByChild("email")
      .equalTo(email)
      .get();
    msgs.forEach((child) => {
      updates[`messages/${child.key}`] = null;
    });
  }

  // Data first. The login is removed only after the data is gone.
  await db.ref().update(updates);
  if (userRecord) await auth.deleteUser(uid);
  return "deleted";
}

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }

  try {
    getAdminApp();

    // Outside production you can test with ?graceDays=0
    let graceDays = DELETE_AFTER_DAYS;
    if (process.env.NODE_ENV !== "production") {
      const g = new URL(request.url).searchParams.get("graceDays");
      if (g !== null && !Number.isNaN(Number(g))) graceDays = Number(g);
    }

    const snap = await getDatabase().ref("deletionRequests").get();
    const requests = snap.val() || {};
    const now = Date.now();
    const summary = {
      checked: 0,
      waiting: 0,
      deleted: [],
      cancelled: [],
      errors: [],
    };

    for (const [uid, req] of Object.entries(requests)) {
      summary.checked += 1;
      const requestedAt = Number(req?.requestedAt) || 0;

      if (!requestedAt || now < requestedAt + graceDays * DAY_MS) {
        summary.waiting += 1;
        continue;
      }

      try {
        const result = await processOne(uid, req, requestedAt);
        summary[result].push(uid);
      } catch (err) {
        console.error("Account deletion failed for", uid, err);
        summary.errors.push({ uid, error: err.message });
      }
    }

    return NextResponse.json(summary);
  } catch (err) {
    console.error("Delete-accounts job failed", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
