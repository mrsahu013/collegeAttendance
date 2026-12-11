/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/activity.ts
 */

import { adminDb } from "@/lib/firebase/admin";

/** Deletes old activity entries in bounded batches. Returns the number removed. */
export async function pruneActivityLogs(olderThanDays: number, maxBatches = 25) {
  const days = Math.min(3650, Math.max(1, Math.floor(olderThanDays)));
  const cutoff = new Date(Date.now() - days * 24 * 3600 * 1000);
  const db = adminDb();
  let deleted = 0;

  for (let batchIndex = 0; batchIndex < maxBatches; batchIndex += 1) {
    const snap = await db
      .collection("activity_logs")
      .where("createdAt", "<", cutoff)
      .limit(400)
      .get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
  }

  return deleted;
}
