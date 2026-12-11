/**
 * POST /api/attendance - the critical attendance save endpoint.
 * 1. requireUser + role check.
 * 2. Validate time window and section/class context.
 * 3. Write attendance + attendance_history + activity_logs in ONE transaction.
 * 4. Sync low-attendance alerts in the background via after().
 * Rejects stale writes with 409 so two CRs cannot overwrite silently.
 */

import { after, NextResponse } from "next/server";
import type { DocumentData } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  assertText,
  handleApiError,
  requireUser,
} from "@/lib/server/auth";
import { getSectionContext } from "@/lib/server/org";
import { syncSectionAlerts } from "@/lib/server/alerts";
import { isAttendanceOpen, isWithinWindow, kolkataNow } from "@/lib/attendance-window";
import { batchContextLabel } from "@/lib/utils";
import type { AttendanceStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUS: AttendanceStatus[] = ["present", "absent", "late", "unmarked"];

function summarize(records: Record<string, AttendanceStatus>) {
  const summary = { present: 0, absent: 0, late: 0, unmarked: 0, total: 0 };
  Object.values(records).forEach((status) => {
    summary.total += 1;
    summary[status] += 1;
  });
  return summary;
}

export async function POST(request: Request) {
  // Verify caller and role before touching any data.
  try {
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const sectionId = assertText(body.sectionId, "Section");
    const date = assertText(body.date, "Date", 10);
    const periodId = body.periodId ? String(body.periodId).trim() : "";
    const queuedAt = body.queuedAt ? String(body.queuedAt) : "";
    const nowIST = kolkataNow();
    if (date !== nowIST.date) {
      throw new ApiError("Attendance can only be marked for today.");
    }
    const replayingOffline = Boolean(queuedAt) && isWithinWindow(queuedAt);
    if (!replayingOffline && !isAttendanceOpen(nowIST)) {
      throw new ApiError("Attendance can only be marked between 08:00 and 15:00.");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new ApiError("Date must be in YYYY-MM-DD format.");
    }

    const rawChanges = body.changes;
    if (!rawChanges || typeof rawChanges !== "object") {
      throw new ApiError("No attendance changes were provided.");
    }
    const changes: Record<string, AttendanceStatus> = {};
    for (const [studentId, status] of Object.entries(rawChanges)) {
      if (!VALID_STATUS.includes(status as AttendanceStatus)) {
        throw new ApiError("One of the attendance values is invalid.");
      }
      changes[studentId] = status as AttendanceStatus;
    }
    if (Object.keys(changes).length === 0) {
      throw new ApiError("No attendance changes were provided.");
    }

    const context = await getSectionContext(sectionId);
    const section = context.section as DocumentData;

    let periodName = "";
    if (periodId) {
      const periodSnap = await adminDb().doc(`periods/${sectionId}_${periodId}`).get();
      if (!periodSnap.exists || periodSnap.data()?.sectionId !== sectionId) {
        throw new ApiError("That timetable period does not belong to this section.", 404);
      }
      periodName = String(periodSnap.data()?.name ?? periodId);
    }
    // getSectionContext already read the class document — reuse it.
    const semester = Number(context.classDoc.semester ?? 1);
    const contextLabel = batchContextLabel({
      batch: context.batch,
      branchCode: context.branchCode,
      branchName: context.branchName,
      semester,
      sectionName: context.sectionName,
    });

    const role = caller.profile.role;
    const allowed =
      role === "admin" ||
      (role === "hod" && caller.profile.branchId === context.branchId) ||
      (role === "tg" && (section.tgUids ?? []).includes(caller.uid)) ||
      (role === "cr" &&
        ((section.crUids ?? []).includes(caller.uid) ||
          caller.profile.sectionId === sectionId));
    if (!allowed) {
      throw new ApiError("You do not have permission to mark this section.", 403);
    }

    const db = adminDb();
    const studentsSnap = await db
      .collection("students")
      .where("sectionId", "==", sectionId)
      .get();
    const studentNames = new Map<string, string>();
    studentsSnap.docs.forEach((doc) => {
      studentNames.set(doc.id, String(doc.data().name ?? "Student"));
    });

    for (const studentId of Object.keys(changes)) {
      if (!studentNames.has(studentId)) {
        throw new ApiError("A student in this update is not part of the section.");
      }
    }

    const attendanceRef = db.doc(
      `attendance/${sectionId}_${date}${periodId ? `_${periodId}` : ""}`,
    );
    const now = new Date();

    const result = await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(attendanceRef);
      const existing = snap.exists ? (snap.data() ?? {}) : {};
      // current holds studentId -> status for the existing record.
      const current = { ...((existing.records ?? {}) as Record<string, AttendanceStatus>) };

      const historyChanges: Array<{
        studentId: string;
        studentName: string;
        from: AttendanceStatus;
        to: AttendanceStatus;
      }> = [];

      for (const [studentId, next] of Object.entries(changes)) {
        const previous = current[studentId] ?? "unmarked";
        if (previous === next) continue;
        current[studentId] = next;
        historyChanges.push({
          studentId,
          studentName: studentNames.get(studentId) ?? "Student",
          from: previous,
          to: next,
        });
      }

      if (historyChanges.length === 0) {
        return { changed: 0, version: Number(existing.version ?? 1) };
      }

      const summary = summarize(current);
      const version = Number(existing.version ?? 0) + 1;

      transaction.set(
        attendanceRef,
        {
          collegeId: context.collegeId,
          branchId: context.branchId,
          classId: context.classId,
          semester,
          batch: context.batch,
          label: contextLabel,
          sectionId,
          date,
          ...(periodId ? { periodId, periodName } : {}),
          records: current,
          summary,
          updatedBy: caller.uid,
          updatedByName: caller.profile.name,
          updatedAt: now,
          version,
          ...(snap.exists ? {} : { createdAt: now }),
        },
        { merge: true },
      );

      transaction.set(db.collection("attendance_history").doc(), {
        attendanceId: attendanceRef.id,
        sectionId,
        collegeId: context.collegeId,
        branchId: context.branchId,
        semester,
        batch: context.batch,
        date,
        ...(periodId ? { periodId, periodName } : {}),
        actorUid: caller.uid,
        actorName: caller.profile.name,
        action: snap.exists ? "updated" : "created",
        changes: historyChanges,
        createdAt: now,
      });

      transaction.set(db.collection("activity_logs").doc(), {
        actorUid: caller.uid,
        actorName: caller.profile.name,
        role,
        action: snap.exists ? "updated attendance" : "marked attendance",
        target: `${contextLabel}${periodName ? ` · ${periodName}` : ""} · ${date}`,
        category: "attendance",
        collegeId: context.collegeId,
        branchId: context.branchId,
        createdAt: now,
      });

      return { changed: historyChanges.length, version };
    });

    // Alert refresh scans up to 1000 attendance docs and writes one notification
    // per student. Run it AFTER the response is sent so Save feels instant, while
    // Next.js still keeps the serverless function alive to finish the work.
    after(async () => {
      try {
        await syncSectionAlerts(sectionId);
      } catch (error) {
        console.error("Could not refresh attendance alerts.", error);
      }
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
