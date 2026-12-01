import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Non-secret diagnostic for checking a Vercel deployment's configuration. */
export async function GET() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT ?? "";
  const projectId = /"project_id"\s*:\s*"([^"]+)"/.exec(raw)?.[1] ?? null;
  const clientProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";

  return NextResponse.json({
    ok: true,
    environment: process.env.VERCEL_ENV ?? "local",
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    serviceAccountConfigured: Boolean(raw),
    serviceAccountProjectId: projectId,
    clientProjectId: clientProjectId || null,
    projectsMatch: Boolean(projectId && clientProjectId && projectId === clientProjectId),
    clientApiKeyConfigured: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
    clientAuthDomainConfigured: Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET),
  });
}
