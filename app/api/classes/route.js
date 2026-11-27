// app/api/classes/route.js
// Creates and deletes classes. A class can exist before its CR account.
import { NextResponse } from "next/server";
import { readCaller, errorResponse } from "@/lib/server/adminApp";
import { createClass, deleteClass } from "@/lib/server/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json();
    return NextResponse.json(await createClass(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json();
    return NextResponse.json(await deleteClass(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}
