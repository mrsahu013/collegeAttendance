/**
 * Platform-wide attendance thresholds.
 *
 * - MINIMUM: the pass/fail line (60%).
 * - ALERT: when a student is flagged for follow-up (75%).
 * - EXCELLENT: top band used in badges (85%).
 *
 * Override with NEXT_PUBLIC_ATTENDANCE_MINIMUM / NEXT_PUBLIC_ATTENDANCE_ALERT /
 * NEXT_PUBLIC_ATTENDANCE_EXCELLENT if a college needs different numbers.
 */
function threshold(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : fallback;
}

export const ATTENDANCE_MINIMUM = threshold(process.env.NEXT_PUBLIC_ATTENDANCE_MINIMUM, 60);
export const ATTENDANCE_ALERT = threshold(process.env.NEXT_PUBLIC_ATTENDANCE_ALERT, 75);
export const ATTENDANCE_EXCELLENT = threshold(process.env.NEXT_PUBLIC_ATTENDANCE_EXCELLENT, 85);

export function attendanceBand(percent: number) {
  if (percent >= ATTENDANCE_EXCELLENT) return "excellent" as const;
  if (percent >= ATTENDANCE_ALERT) return "good" as const;
  if (percent >= ATTENDANCE_MINIMUM) return "low" as const;
  return "critical" as const;
}

export function isBelowMinimum(percent: number) {
  return percent < ATTENDANCE_MINIMUM;
}

export function needsAttention(percent: number) {
  return percent < ATTENDANCE_ALERT;
}
