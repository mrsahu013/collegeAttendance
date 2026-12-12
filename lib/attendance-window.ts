/**
 * Developer note: Shared project module.
 * File: lib/attendance-window.ts
 */

/**
 * Attendance window (Asia/Kolkata): 08:00 – 15:00, current day only.
 * Shared by the CR UI and the API so the rule cannot be bypassed.
 */

// Start of the marking window, in minutes from midnight (8 * 60 = 08:00).
export const ATTENDANCE_START_MINUTES = 8 * 60;

// End of the marking window (15 * 60 = 15:00). This value is EXCLUSIVE.
export const ATTENDANCE_END_MINUTES = 15 * 60;

// All comparisons are done in Indian Standard Time, regardless of server locale.
export const ATTENDANCE_TIMEZONE = "Asia/Kolkata";

/**
 * Convert a JS Date into { date, minutes, time } in Asia/Kolkata.
 * `date` is YYYY-MM-DD, `minutes` is minutes since midnight, `time` is HH:mm.
 */
export function kolkataNow(date = new Date()) {
  // dateText gives the calendar date in IST (used to compare with the selected CR date).
  const dateText = new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

  // Read hour/minute separately with en-GB so we always get a 24-hour clock.
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ATTENDANCE_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  // Pull the hour and minute parts out of the formatted result.
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);

  // Zero-padded HH:mm string for the UI ("Time in" / "Time out" label).
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  // minutes is what the window check compares against.
  return { date: dateText, minutes: hour * 60 + minute, time };
}

/** Optional admin overrides from platform_settings (DB-backed Control tab). */
export interface WindowOverride {
  startMinutes?: number;
  endMinutes?: number;
}

/** True only when the current IST time is inside the window. */
export function isAttendanceOpen(now = kolkataNow(), override: WindowOverride = {}) {
  const start = override.startMinutes ?? ATTENDANCE_START_MINUTES;
  const end = override.endMinutes ?? ATTENDANCE_END_MINUTES;
  // End time is exclusive: at 15:00 exactly, marking is closed.
  return now.minutes >= start && now.minutes < end;
}

/** Same check, but for an arbitrary timestamp (used by the API on queued saves). */
export function isWithinWindow(value: string | Date, override: WindowOverride = {}) {
  return isAttendanceOpen(kolkataNow(new Date(value)), override);
}
