/**
 *
 *   imports in lib/auth-context.tsx / lib/api-client.ts back to those files.
 *
 * Uses the PUBLISHABLE (anon) key only — never the secret key in the browser.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** Browser client: auth session is persisted in localStorage. */
export const supabase = createClient(url, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
