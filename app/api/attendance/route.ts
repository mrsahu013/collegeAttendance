/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/attendance/route.ts
 */

/**
 * POST /api/attendance - the critical attendance save endpoint.
 * 1. requireUser + role check.
 * 2. Validate time window and section/class context.
 * 3. Write attendance + attendance_history + activity_logs in ONE transaction.
 * 4. Sync low-attendance alerts in the background via after().
 * Rejects stale writes with 409 so two CRs cannot overwrite silently.
 *
 * with adminDb() refs. Supabase has no client-side transaction API, so the
 * attendance upsert/history/activity writes run sequentially; a client-supplied
 * `version` is checked against the stored one for the same 409 conflict guard.
 */

import { after, NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import {
  ApiError,
  assertText,
  handleApiError,
  requireUser,
} from "@/lib/server/auth";
import { getSectionContext } from "@/lib/server/org";
import { syncSectionAlerts } from "@/lib/server/alerts";
import { isAttendanceOpen, isWithinWindow, kolkataNow } from "@/lib/attendance-window";
import { minutesToTime } from "@/lib/platform-settings";
import { assertMarkingEnabled } from "@/lib/server/settings";
import { batchContextLabel } from "@/lib/utils";
import type { AttendanceStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// late/unmarked are legacy values kept for old records; CR UI now uses present/absent only.
const VALID_STATUS: AttendanceStatus[] = ["present", "absent", "late", "unmarked"];

/** Build the present/absent/late/unmarked/total counters for a records map. */
function summarize(records: Record<string, AttendanceStatus>) {
  const summary = { present: 0, absent: 0, late: 0, unmarked: 0, total: 0 };
  Object.values(records).forEach((status) => {
    summary.total += 1;
    summary[status] += 1;
  });
  return summary;
}

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  // Verify caller and role before touching any data.
  try {
    // Step 1: authenticate and read the request body.
    const caller = await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const sectionId = assertText(body.sectionId, "Section");
    const date = assertText(body.date, "Date", 10);
    const periodId = body.periodId ? String(body.periodId).trim() : "";
    // queuedAt lets the API accept an offline draft saved inside the window.
    const queuedAt = body.queuedAt ? String(body.queuedAt) : "";
    // Admin-controlled settings (window + global pause) are read at runtime.
    const settings = await assertMarkingEnabled();
    const windowOverride = {
      startMinutes: settings.attendanceStartMinutes,
      endMinutes: settings.attendanceEndMinutes,
    };
    const nowIST = kolkataNow();
    // Today-only rule: compare CR date with IST date (not browser date).
    if (date !== nowIST.date) {
      throw new ApiError("Attendance can only be marked for today.");
    }
    // Offline replay is allowed if the draft was queued while window was open.
    const replayingOffline = Boolean(queuedAt) && isWithinWindow(queuedAt, windowOverride);
    // Live save must be inside the window; otherwise reject.
    if (!replayingOffline && !isAttendanceOpen(nowIST, windowOverride)) {
      throw new ApiError(
        `Attendance can only be marked between ${minutesToTime(settings.attendanceStartMinutes)} and ${minutesToTime(settings.attendanceEndMinutes)}.`,
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new ApiError("Date must be in YYYY-MM-DD format.");
    }

    // Step 2: validate the changes payload (studentId -> status).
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

    // Step 3: resolve section -> class -> branch/batch/semester in one helper.
    const context = await getSectionContext(sectionId);
    const section = context.section as Record<string, any>;
    const db = supabaseAdmin();

    let periodName = "";
    if (periodId) {
      const { data: period } = await db
        .from("periods")
        .select("*")
        .eq("id", `${sectionId}_${periodId}`)
        .maybeSingle();
      if (!period || String((period as any).section_id ?? "") !== sectionId) {
        throw new ApiError("That timetable period does not belong to this section.", 404);
      }
      periodName = String((period as any).name ?? periodId);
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

    // Step 4: role+scope check. HOD limited to branch, TG to assigned sections,
    // CR to their section. Admin is unrestricted.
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

    const { data: studentRows, error: studentsError } = await db
      .from("students")
      .select("id, name")
      .eq("section_id", sectionId);
    if (studentsError) throw new Error(studentsError.message);
    const studentNames = new Map<string, string>();
    (studentRows ?? []).forEach((row: any) => {
      studentNames.set(String(row.id), String(row.name ?? "Student"));
    });

    for (const studentId of Object.keys(changes)) {
      if (!studentNames.has(studentId)) {
        throw new ApiError("A student in this update is not part of the section.");
      }
    }

    // Stable PK: one row per section/date(/period). Two CRs edit the same row.
    const attendanceId = `${sectionId}_${date}${periodId ? `_${periodId}` : ""}`;
    const now = new Date();
    const nowIso = now.toISOString();

    // the three writes below. Supabase applies them in order; a client-supplied
    // version is checked first so stale writers still get the same 409 guard.
    const { data: existing, error: readError } = await db
      .from("attendance")
      .select("*")
      .eq("id", attendanceId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);

    const requestedVersion =
      body.version === undefined || body.version === null ? null : Number(body.version);
    if (
      requestedVersion !== null &&
      Number.isFinite(requestedVersion) &&
      existing &&
      requestedVersion !== Number((existing as any).version ?? 1)
    ) {
      throw new ApiError("Attendance was updated by someone else. Refresh and try again.", 409);
    }

    // current holds studentId -> status for the existing record.
    const current = { ...(((existing as any)?.records ?? {}) as Record<string, AttendanceStatus>) };

    const historyChanges: Array<{
      studentId: string;
      studentName: string;
      from: AttendanceStatus;
      to: AttendanceStatus;
    }> = [];

    for (const [studentId, next] of Object.entries(changes)) {
      // Only real changes produce a history entry (no-op saves are skipped).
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

    // No-op saves skip every write (same as the old transaction callback),
    // but still reach the after() alert refresh below.
    let result: { changed: number; version: number };
    if (historyChanges.length === 0) {
      result = { changed: 0, version: Number((existing as any)?.version ?? 1) };
    } else {
      // Recompute counters and bump version for optimistic concurrency.
      const summary = summarize(current);
      const version = Number((existing as any)?.version ?? 0) + 1;

      const { error: attendanceError } = await db.from("attendance").upsert({
        id: attendanceId,
        college_id: context.collegeId,
        branch_id: context.branchId,
        class_id: context.classId,
        semester,
        batch: context.batch,
        label: contextLabel,
        section_id: sectionId,
        date,
        ...(periodId ? { period_id: periodId, period_name: periodName } : {}),
        records: current,
        summary,
        updated_by: caller.uid,
        updated_by_name: caller.profile.name,
        updated_at: nowIso,
        created_at: (existing as any)?.created_at ?? nowIso,
        version,
      });
      if (attendanceError) throw new Error(attendanceError.message);

      const { error: historyError } = await db.from("attendance_history").upsert({
        id: crypto.randomUUID(),
        attendance_id: attendanceId,
        section_id: sectionId,
        college_id: context.collegeId,
        branch_id: context.branchId,
        semester,
        batch: context.batch,
        date,
        ...(periodId ? { period_id: periodId, period_name: periodName } : {}),
        actor_uid: caller.uid,
        actor_name: caller.profile.name,
        action: existing ? "updated" : "created",
        changes: historyChanges,
        created_at: nowIso,
      });
      if (historyError) throw new Error(historyError.message);

      const { error: activityError } = await db.from("activity_logs").upsert({
        id: crypto.randomUUID(),
        actor_uid: caller.uid,
        actor_name: caller.profile.name,
        role,
        action: existing ? "updated attendance" : "marked attendance",
        target: `${contextLabel}${periodName ? ` · ${periodName}` : ""} · ${date}`,
        category: "attendance",
        college_id: context.collegeId,
        branch_id: context.branchId,
        created_at: nowIso,
      });
      if (activityError) throw new Error(activityError.message);

      result = { changed: historyChanges.length, version };
    }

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
