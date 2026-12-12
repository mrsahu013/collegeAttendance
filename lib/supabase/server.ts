/**
 *
 *
 * Uses the SECRET key (`SUPABASE_SECRET_KEY`) — server only, never exposed.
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
