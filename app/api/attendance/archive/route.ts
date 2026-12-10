import { NextResponse } from "next/server";
import type { DocumentData, Query } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { handleApiError, requireRole, requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only archive access for HOD/Admin. Firestore rules deny direct browser
 * reads of attendance_archive, so the Admin SDK serves it here with branch
 * scoping for HODs.
 */
export async function GET(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    const branchId = caller.profile.role === "hod" ? caller.profile.branchId : undefined;
    let query: Query<DocumentData> = adminDb().collection("attendance_archive");
    if (branchId) query = query.where("branchId", "==", branchId);

    const snap = await query.limit(600).get();
    const docs: Array<Record<string, unknown> & { id: string }> = snap.docs.map((doc) => {
      const data = (doc.data() ?? {}) as Record<string, unknown> & {
        archivedAt?: { toDate?: () => Date } | string;
      };
      const raw = data.archivedAt;
      const archivedAt =
        typeof raw === "string"
          ? raw
          : raw && typeof (raw as { toDate?: () => Date }).toDate === "function"
            ? (raw as { toDate: () => Date }).toDate().toISOString()
            : null;
      return { id: doc.id, ...data, archivedAt };
    });

    docs.sort((a, b) => {
      const aTime = Number((a.archivedAt as { seconds?: number } | undefined)?.seconds ?? 0);
      const bTime = Number((b.archivedAt as { seconds?: number } | undefined)?.seconds ?? 0);
      if (bTime !== aTime) return bTime - aTime;
      return String(b.date ?? "").localeCompare(String(a.date ?? ""));
    });

    return NextResponse.json({ ok: true, docs });
  } catch (error) {
    return handleApiError(error);
  }
}
