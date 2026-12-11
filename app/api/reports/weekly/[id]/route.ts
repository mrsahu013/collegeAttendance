/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/reports/weekly/[id]/route.ts
 */

/**
 * Weekly report download endpoint for HOD reports tab.
 */

import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

import { supabaseAdmin } from "@/lib/supabase/server";
import { ApiError, handleApiError, requireRole, requireUser } from "@/lib/server/auth";

// FIREBASE ROLLBACK NOTE: the old route read weekly_reports/{id} with adminDb().
// Supabase keeps rows/studentRows/branchName inside the `payload` jsonb column.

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
    const { data: row } = await supabaseAdmin()
      .from("weekly_reports")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!row) throw new ApiError("Report not found.", 404);
    const payload = (row.payload ?? {}) as Record<string, any>;
    // Preserve the Firestore document shape consumed by the XLSX writer.
    const report = {
      ...(row as any),
      branchId: String((row as any).branch_id ?? ""),
      branchName: payload.branchName ?? payload.branch_name ?? "",
      startDate: payload.startDate ?? payload.start_date ?? "",
      endDate: payload.endDate ?? payload.end_date ?? "",
      rows: payload.rows ?? [],
      studentRows: payload.studentRows ?? payload.student_rows ?? [],
    };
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
