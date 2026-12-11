/**
 * Create/reset the Super Admin in Supabase.
 * Run after supabase/schema.sql is applied:
 *   node scripts/seed-supabase-admin.mjs
 * Credentials are read from .env.local (SUPABASE_SECRET_KEY).
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const txt = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
function env(name) {
  const m = new RegExp("^" + name + "\\s*=\\s*(.*)$", "m").exec(txt);
  return m ? m[1].replace(/^["']|["']$/g, "").trim() : "";
}
const url = env("NEXT_PUBLIC_SUPABASE_URL");
const secret = env("SUPABASE_SECRET_KEY");
const email = process.env.SAHU_ADMIN_EMAIL || "admin@sirt.in";
const password = process.env.SAHU_ADMIN_PASSWORD || "Admin@2026";
const name = process.env.SAHU_ADMIN_NAME || "Super Admin";

if (!url || !secret) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY missing in .env.local");
const db = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

const { data: existing } = await db.auth.admin.listUsers();
let user = existing?.users?.find((u) => u.email === email);
if (user) {
  await db.auth.admin.updateUserById(user.id, { password, user_metadata: { name } });
} else {
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  user = created.data.user;
}
if (!user) throw new Error("Could not create admin auth user");

const now = new Date().toISOString();
await db.from("users").upsert({
  uid: user.id, name, username: "admin", role: "admin", email,
  status: "active", must_change_password: false, created_at: now, updated_at: now,
});
await db.from("usernames").upsert({ username: "admin", uid: user.id, email, role: "admin", created_at: now });
console.log(`Supabase admin ready: ${email} / ${password} (uid ${user.id})`);
