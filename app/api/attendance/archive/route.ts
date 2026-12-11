/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/attendance/archive/route.ts
 */

import { NextResponse } from "next/server";
import type { DocumentData, Query } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  handleApiError,
  logActivity,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getSection } from "@/lib/server/org";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only archive access for HOD/Admin. Firestore rules deny direct browser
 * reads of attendance_archive, so the Admin SDK serves it here with branch
 * scoping for HODs.
 */
export async function GET(request: Request) {
  try {
    // Step 1: only admin/hod; HOD is limited to their own branch below.
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    // Admin sees everything; HOD gets a Firestore branch filter.
    const branchId = caller.profile.role === "hod" ? caller.profile.branchId : undefined;
    let query: Query<DocumentData> = adminDb().collection("attendance_archive");
    if (branchId) query = query.where("branchId", "==", branchId);

    // Cap results so the page stays fast; 600 archive docs is plenty.
    const snap = await query.limit(600).get();
    const docs: Array<Record<string, unknown> & { id: string }> = snap.docs.map((doc) => {
      const data = (doc.data() ?? {}) as Record<string, unknown> & {
        archivedAt?: { toDate?: () => Date } | string;
      };
      // Firestore Timestamp -> ISO string so JSON response stays serializable.
      const raw = data.archivedAt;
      const archivedAt =
        typeof raw === "string"
          ? raw
          : raw && typeof (raw as { toDate?: () => Date }).toDate === "function"
            ? (raw as { toDate: () => Date }).toDate().toISOString()
            : null;
      return { id: doc.id, ...data, archivedAt };
    });

    // Newest archive first, then by date for stable ordering.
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

/**
 * Permanently delete one archived semester group (semester + section) from
 * the server. HOD is restricted to their own branch.
 */
export async function DELETE(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod"]);

    // Step 1: validate target (semester 1-8 + section id).
    const body = (await request.json()) as { semester?: number; sectionId?: string };
    const semester = Number(body.semester);
    const sectionId = String(body.sectionId ?? "").trim();
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError("Select a valid semester.", 400);
    }
    if (!sectionId) throw new ApiError("Section is required.", 400);

    // Step 2: verify the section belongs to the HOD's branch (server-side!).
    const section = await getSection(sectionId);
    const branchId = String(section.branchId ?? "");
    if (caller.profile.role === "hod" && branchId !== caller.profile.branchId) {
      throw new ApiError("That archive is outside your branch.", 403);
    }

    // Step 3: collect all archived docs for this section, then filter by semester.
    const snap = await adminDb()
      .collection("attendance_archive")
      .where("sectionId", "==", sectionId)
      .get();
    const docs = snap.docs.filter((doc) => {
      const data = doc.data() ?? {};
      return Number(data.archivedSemester ?? data.semester ?? 0) === semester;
    });

    // Step 4: delete in batches of 400 (Firestore batch limit is 500).
    for (let index = 0; index < docs.length; index += 400) {
      const batch = adminDb().batch();
      for (const doc of docs.slice(index, index + 400)) batch.delete(doc.ref);
      await batch.commit();
    }

    if (docs.length) {
      await logActivity({
        actorUid: caller.uid,
        actorName: caller.profile.name,
        role: caller.profile.role,
        action: "deleted archived attendance",
        target: `Sem ${semester} · ${String(section.name ?? sectionId)} · ${docs.length} sessions`,
        category: "attendance",
        collegeId: String(section.collegeId ?? caller.profile.collegeId ?? ""),
        branchId,
      });
    }

    return NextResponse.json({ ok: true, deleted: docs.length });
  } catch (error) {
    return handleApiError(error);
  }
}
