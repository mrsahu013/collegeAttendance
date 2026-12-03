import { NextResponse } from "next/server";

import { handleApiError, requireUser } from "@/lib/server/auth";
import { previewGeneratedUsername } from "@/lib/server/generated-username";
import type { GeneratedRole } from "@/lib/generated-username";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES: GeneratedRole[] = ["hod", "tg", "cr", "parent"];

export async function POST(request: Request) {
  try {
    await requireUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const role = ROLES.includes(body.role as GeneratedRole)
      ? (body.role as GeneratedRole)
      : "cr";
    const result = await previewGeneratedUsername({
      collegeId: body.collegeId ? String(body.collegeId) : undefined,
      branchId: body.branchId ? String(body.branchId) : undefined,
      sectionId: body.sectionId ? String(body.sectionId) : undefined,
      role,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
