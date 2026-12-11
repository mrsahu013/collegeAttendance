/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/health/route.ts
 */

import { NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Non-secret diagnostic for checking a Vercel deployment's configuration. */
export async function GET() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT ?? "";
  const projectId = /"project_id"\s*:\s*"([^"]+)"/.exec(raw)?.[1] ?? null;
  const clientProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";

  let adminCheck = "ok";
  try {
    const snap = await adminDb().doc("usernames/admin").get();
    adminCheck = snap.exists ? "admin doc found" : "admin doc missing";
  } catch (error) {
    adminCheck = `error: ${error instanceof Error ? error.message : String(error)}`;
  }

  return NextResponse.json({
    ok: true,
    environment: process.env.VERCEL_ENV ?? "local",
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    adminCheck,
    serviceAccountConfigured: Boolean(raw),
    serviceAccountProjectId: projectId,
    clientProjectId: clientProjectId || null,
    projectsMatch: Boolean(projectId && clientProjectId && projectId === clientProjectId),
    clientApiKeyConfigured: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
    clientAuthDomainConfigured: Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET),
  });
}
