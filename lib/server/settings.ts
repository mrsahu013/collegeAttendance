/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/settings.ts
 */

/** Platform settings read from Supabase at runtime (no redeploy needed). */
import { supabaseAdmin } from "@/lib/supabase/server";
import { logActivity } from "./auth";
import { ApiError } from "./auth";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  SETTING_KEYS,
  type PlatformSettings,
} from "@/lib/platform-settings";
import type { UserProfile } from "@/lib/types";

/** Read current platform settings, falling back to defaults per missing key. */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  const { data, error } = await supabaseAdmin()
    .from("platform_settings")
    .select("key,value");
  if (error) throw new Error(error.message);

  const raw: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of data ?? []) {
    const field = (Object.keys(SETTING_KEYS) as Array<keyof PlatformSettings>).find(
      (name) => SETTING_KEYS[name] === String((row as { key?: unknown }).key ?? ""),
    );
    if (field) raw[field] = (row as { value?: unknown }).value;
  }
  return normalizeSettings(raw);
}

/** Save an admin's settings patch and write an audit entry. */
export async function savePlatformSettings(
  caller: UserProfile,
  patch: Partial<PlatformSettings>,
): Promise<PlatformSettings> {
  const current = await getPlatformSettings();
  const next = normalizeSettings({ ...current, ...patch });
  const now = new Date().toISOString();

  for (const field of Object.keys(SETTING_KEYS) as Array<keyof PlatformSettings>) {
    if (JSON.stringify(current[field]) === JSON.stringify(next[field])) continue;
    const { error } = await supabaseAdmin()
      .from("platform_settings")
      .upsert({
        key: SETTING_KEYS[field],
        value: next[field] as never,
        updated_at: now,
        updated_by: caller.uid,
      }, { onConflict: "key" });
    if (error) throw new Error(error.message);
  }

  await logActivity({
    actorUid: caller.uid,
    actorName: caller.name,
    role: caller.role,
    action: "updated platform settings",
    target: Object.keys(patch).join(", ") || "settings",
    category: "structure",
    collegeId: caller.collegeId,
    branchId: caller.branchId,
  });
  return next;
}

/** Guard used by the attendance API when the admin pauses marking globally. */
export async function assertMarkingEnabled() {
  const settings = await getPlatformSettings();
  if (settings.markingPaused) {
    throw new ApiError("Attendance marking is temporarily paused by the administrator.", 403);
  }
  return settings;
}
