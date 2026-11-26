// app/api/accounts/assign/route.js
import { NextResponse } from "next/server";
import { readCaller, errorResponse } from "@/lib/server/adminApp";
import { assignClass } from "@/lib/server/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json();
    return NextResponse.json(await assignClass(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}
