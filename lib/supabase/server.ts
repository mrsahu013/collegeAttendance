/**
 * Supabase server client (REPLACES lib/firebase/admin.ts for API routes).
 *
 * FIREBASE ROLLBACK NOTE:
 *   Old server code used Firebase Admin SDK with a service account. When
 *   rolling back, restore lib/firebase/admin.ts and lib/server/*.ts imports.
 *
 * Uses the SECRET key (`SUPABASE_SECRET_KEY`) — server only, never exposed.
 * Service-role style access bypasses RLS, matching Firebase Admin behaviour.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";

/** Single server client used by every API route and lib/server module. */
export function supabaseAdmin() {
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
