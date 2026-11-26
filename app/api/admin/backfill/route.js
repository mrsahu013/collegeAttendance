// app/api/admin/backfill/route.js
import { NextResponse } from "next/server";
import { readCaller, errorResponse } from "@/lib/server/adminApp";
import { backfillDepartments } from "@/lib/server/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json().catch(() => ({}));
    return NextResponse.json(await backfillDepartments(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}
