/**
 * Attendance window (Asia/Kolkata): 08:00 – 15:00, current day only.
 * Shared by the CR UI and the API so the rule cannot be bypassed.
 */
export const ATTENDANCE_START_MINUTES = 8 * 60;
export const ATTENDANCE_END_MINUTES = 15 * 60;
export const ATTENDANCE_TIMEZONE = "Asia/Kolkata";

export function kolkataNow(date = new Date()) {
  const dateText = new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ATTENDANCE_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  return { date: dateText, minutes: hour * 60 + minute, time };
}

export function isAttendanceOpen(now = kolkataNow()) {
  // End time is exclusive: at 15:00 exactly, marking is closed.
  return now.minutes >= ATTENDANCE_START_MINUTES && now.minutes < ATTENDANCE_END_MINUTES;
}

export function isWithinWindow(value: string | Date) {
  return isAttendanceOpen(kolkataNow(new Date(value)));
}
