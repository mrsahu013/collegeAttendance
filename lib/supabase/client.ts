/**
 * Supabase browser client (REPLACES lib/firebase/client.ts).
 *
 * FIREBASE ROLLBACK NOTE:
 *   To go back to Firebase, restore lib/firebase/client.ts and switch the
 *   imports in lib/auth-context.tsx / lib/api-client.ts back to those files.
 *   No Supabase table stores Firebase-specific secrets, so a rollback only
 *   needs the old code + the archived Firestore data.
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
