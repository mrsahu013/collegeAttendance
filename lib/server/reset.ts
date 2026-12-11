/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/reset.ts — SUPABASE VERSION.
 *
 * FIREBASE ROLLBACK NOTE:
 *   Old version deleted Firestore docs in batches of 400 and removed Auth users
 *   with adminAuth().deleteUser(). Here we batch-delete Postgres rows and use
 *   supabaseAdmin().auth.admin.deleteUser(). Restore the adminDb() file from
 *   git to roll back; `resetWorkspace()` keeps the same return shape.
 */

import { supabaseAdmin } from "@/lib/supabase/server";
import { logActivity } from "@/lib/server/auth";
import { deleteRow, getRows, type Row } from "./db-helpers";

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

// Helper function `clearCollection` (Postgres batch delete by primary key).
async function clearCollection(name: string) {
  const db = supabaseAdmin();
  let deleted = 0;
  for (;;) {
    const { data, error } = await db.from(name).select("id").limit(400);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Row[];
    if (!rows.length) return deleted;
    const ids = rows.map((row) => row.id);
    const { error: deleteError } = await db.from(name).delete().in("id", ids);
    if (deleteError) throw new Error(deleteError.message);
    deleted += ids.length;
  }
}

/**
 * Removes every account and record except the Super Admin user and its
 * username mapping. Intended as a full workspace reset from the website.
 */
export async function resetWorkspace() {
  const users = await getRows("users");
  const removedUsers: string[] = [];
  const usernameRefs: string[] = [];

  for (const row of users) {
    if (row.role === "admin") continue;
    removedUsers.push(String(row.uid));
    const username = String(row.username ?? "").toLowerCase();
    if (username && username !== "admin") usernameRefs.push(username);
  }

  for (const uid of removedUsers) {
    await supabaseAdmin().auth.admin.deleteUser(uid).catch(() => undefined);
  }

  for (const username of usernameRefs) {
    await deleteRow("usernames", "username", username).catch(() => undefined);
  }
  for (const uid of removedUsers) {
    await deleteRow("users", "uid", uid).catch(() => undefined);
  }

  const cleared: Record<string, number> = {};
  for (const name of DATA_COLLECTIONS) {
    cleared[name] = await clearCollection(name);
  }

  const adminProfile = users.find((row) => row.role === "admin");
  await logActivity({
    actorUid: adminProfile ? String(adminProfile.uid) : "system",
    actorName: "System",
    role: "admin",
    action: "reset workspace",
    target: `${removedUsers.length} accounts removed`,
    category: "user",
  });

  return { removedAccounts: removedUsers.length, cleared };
}
