/**
 * Developer note: Shared project module.
 * File: lib/platform-settings.ts
 */

/**
 * Platform-wide settings editable by the Super Admin from /admin?tab=control.
 * Values live in Supabase `platform_settings` and are read at runtime, so
 * changes take effect without a redeploy. This file is safe on client + server.
 */

export interface PlatformSettings {
  /** Attendance window in IST, minutes from midnight (08:00 = 480). */
  attendanceStartMinutes: number;
  /** End is exclusive (15:00 = 900). */
  attendanceEndMinutes: number;
  attendanceMinimum: number;
  attendanceAlert: number;
  attendanceExcellent: number;
  /** When true, CR attendance saving is blocked globally. */
  markingPaused: boolean;
  /** Optional message shown as a banner on every page. */
  maintenanceBanner: string;
}

export const DEFAULT_SETTINGS: PlatformSettings = {
  attendanceStartMinutes: 8 * 60,
  attendanceEndMinutes: 15 * 60,
  attendanceMinimum: 60,
  attendanceAlert: 75,
  attendanceExcellent: 85,
  markingPaused: false,
  maintenanceBanner: "",
};

/** Clamp a number into a range, falling back to the default when invalid. */
function numberIn(value: unknown, min: number, max: number, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

/** Validate/normalize a settings object coming from the DB or an admin form. */
export function normalizeSettings(input: unknown): PlatformSettings {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const settings: PlatformSettings = {
    attendanceStartMinutes: numberIn(
      raw.attendanceStartMinutes, 0, 1439, DEFAULT_SETTINGS.attendanceStartMinutes,
    ),
    attendanceEndMinutes: numberIn(
      raw.attendanceEndMinutes, 1, 1440, DEFAULT_SETTINGS.attendanceEndMinutes,
    ),
    attendanceMinimum: numberIn(raw.attendanceMinimum, 1, 100, DEFAULT_SETTINGS.attendanceMinimum),
    attendanceAlert: numberIn(raw.attendanceAlert, 1, 100, DEFAULT_SETTINGS.attendanceAlert),
    attendanceExcellent: numberIn(
      raw.attendanceExcellent, 1, 100, DEFAULT_SETTINGS.attendanceExcellent,
    ),
    markingPaused: Boolean(raw.markingPaused),
    maintenanceBanner: String(raw.maintenanceBanner ?? "").trim().slice(0, 300),
  };
  if (settings.attendanceEndMinutes <= settings.attendanceStartMinutes) {
    settings.attendanceEndMinutes = DEFAULT_SETTINGS.attendanceEndMinutes;
  }
  return settings;
}

/** Convert minutes-from-midnight into a HH:mm string for form inputs. */
export function minutesToTime(minutes: number) {
  const value = Math.max(0, Math.min(1439, Math.floor(minutes)));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

/** Convert a HH:mm form value into minutes-from-midnight. */
export function timeToMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** DB key -> settings field name. */
export const SETTING_KEYS: Record<keyof PlatformSettings, string> = {
  attendanceStartMinutes: "attendance_start_minutes",
  attendanceEndMinutes: "attendance_end_minutes",
  attendanceMinimum: "attendance_minimum",
  attendanceAlert: "attendance_alert",
  attendanceExcellent: "attendance_excellent",
  markingPaused: "marking_paused",
  maintenanceBanner: "maintenance_banner",
};
