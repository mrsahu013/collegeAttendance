/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/reset.ts
 */

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/server/auth";

const DATA_COLLECTIONS = [
  "students",
  "attendance",
  "attendance_history",
  "attendance_archive",
  "notifications",
  "weekly_reports",
  "sections",
  "classes",
  "branches",
  "colleges",
  "periods",
  "tg_assignments",
  "cr_assignments",
  "activity_logs",
];

// Helper function `clearCollection`.
async function clearCollection(name: string) {
  const db = adminDb();
  let deleted = 0;
  for (;;) {
    const snap = await db.collection(name).limit(400).get();
    if (snap.empty) return deleted;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
  }
}

/**
 * Removes every account and record except the Super Admin user and its
 * username mapping. Intended as a full workspace reset from the website.
 */
export async function resetWorkspace() {
  const db = adminDb();
  const auth = adminAuth();

  const usersSnap = await db.collection("users").get();
  const removedUsers: string[] = [];
  const usernameRefs: string[] = [];

  for (const doc of usersSnap.docs) {
    const data = doc.data() ?? {};
    if (data.role === "admin") continue;
    removedUsers.push(doc.id);
    const username = String(data.username ?? "").toLowerCase();
    if (username && username !== "admin") usernameRefs.push(username);
  }

  for (const uid of removedUsers) {
    await auth.deleteUser(uid).catch(() => undefined);
  }

  let batch = db.batch();
  let operations = 0;
  for (const username of usernameRefs) {
    batch.delete(db.doc(`usernames/${username}`));
    operations += 1;
    if (operations >= 400) {
      await batch.commit();
      batch = db.batch();
      operations = 0;
    }
  }
  for (const uid of removedUsers) {
    batch.delete(db.doc(`users/${uid}`));
    operations += 1;
    if (operations >= 400) {
      await batch.commit();
      batch = db.batch();
      operations = 0;
    }
  }
  if (operations > 0) await batch.commit();

  const cleared: Record<string, number> = {};
  for (const name of DATA_COLLECTIONS) {
    cleared[name] = await clearCollection(name);
  }

  const adminProfile = usersSnap.docs.find((doc) => doc.data()?.role === "admin");
  await logActivity({
    actorUid: adminProfile?.id ?? "system",
    actorName: "System",
    role: "admin",
    action: "reset workspace",
    target: `${removedUsers.length} accounts removed`,
    category: "user",
  });

  return { removedAccounts: removedUsers.length, cleared };
}
