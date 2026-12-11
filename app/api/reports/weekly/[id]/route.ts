/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/reports/weekly/[id]/route.ts
 */

/**
 * Weekly report download endpoint for HOD reports tab.
 */

import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

import { adminDb } from "@/lib/firebase/admin";
import { ApiError, handleApiError, requireRole, requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Loader/getter: reads and returns data for `GET`.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const caller = await requireUser(request);
    const { id } = await params;
    const snap = await adminDb().doc(`weekly_reports/${id}`).get();
    if (!snap.exists) throw new ApiError("Report not found.", 404);
    const report = snap.data() ?? {};
    if (caller.profile.role === "hod" && report.branchId !== caller.profile.branchId) {
      throw new ApiError("That report is outside your branch.", 403);
    }
    requireRole(caller.profile, ["admin", "hod"]);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet((report.rows ?? []) as Record<string, unknown>[]),
      "Sessions",
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet((report.studentRows ?? []) as Record<string, unknown>[]),
      "Per-student",
    );
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const filename = `weekly-report-${String(report.branchName ?? "branch").replace(/[^\w.-]+/g, "_")}-${String(report.week ?? "").replace(/[^\w.-]+/g, "_")}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
