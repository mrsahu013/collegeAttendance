// app/api/accounts/route.js
// Creates, updates and deletes hierarchy accounts. Server-only.
import { NextResponse } from "next/server";
import { readCaller, errorResponse } from "@/lib/server/adminApp";
import {
  createAccount,
  updateAccount,
  deleteAccount,
} from "@/lib/server/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json();
    return NextResponse.json(await createAccount(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json();
    return NextResponse.json(await updateAccount(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(request) {
  try {
    const caller = await readCaller(request);
    const body = await request.json();
    return NextResponse.json(await deleteAccount(caller, body));
  } catch (err) {
    return errorResponse(err);
  }
}
