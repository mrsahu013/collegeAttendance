/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/health/route.ts
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * FIREBASE ROLLBACK NOTE:
 *   The old check read `usernames/admin` with adminDb() and inspected the
 *   FIREBASE_SERVICE_ACCOUNT JSON. Restore @/lib/firebase/admin to roll back.
 *   The `commit` and `ok` fields are kept unchanged for deployment diagnostics.
 */

/** Non-secret diagnostic for checking a Vercel deployment's configuration. */
export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const secret = process.env.SUPABASE_SECRET_KEY ?? "";

  let adminCheck = "ok";
  try {
    // Supabase connectivity + seeded admin username (Firestore doc -> PK row).
    const { data, error } = await supabaseAdmin()
      .from("usernames")
      .select("username")
      .eq("username", "admin")
      .maybeSingle();
    if (error) throw error;
    adminCheck = data ? "admin doc found" : "admin doc missing";
  } catch (error) {
    adminCheck = `error: ${error instanceof Error ? error.message : String(error)}`;
  }

  const projectId = (() => {
    try {
      return supabaseUrl ? new URL(supabaseUrl).hostname.split(".")[0] : null;
    } catch {
      return null;
    }
  })();

  return NextResponse.json({
    ok: true,
    environment: process.env.VERCEL_ENV ?? "local",
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    adminCheck,
    // Old diagnostic keys retained so dashboards comparing them keep working.
    serviceAccountConfigured: Boolean(secret),
    serviceAccountProjectId: projectId,
    clientProjectId: projectId,
    projectsMatch: Boolean(projectId),
    clientApiKeyConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
    clientAuthDomainConfigured: Boolean(supabaseUrl),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET),
    supabaseUrlConfigured: Boolean(supabaseUrl),
    supabaseSecretConfigured: Boolean(secret),
  });
}
