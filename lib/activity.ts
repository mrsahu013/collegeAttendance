/**
 * Developer note: Shared project module.
 * File: lib/activity.ts
 */

import type { ActivityCategory } from "./types";

/**
 * Classify an activity log entry so the Super Admin can separate
 * account / setup work from attendance marking.
 *
 * Older log documents do not store a category, so we infer it from the
 * action text and keep the admin feed useful after an upgrade.
 */
export function inferActivityCategory(action: string): ActivityCategory {
  const value = String(action ?? "").toLowerCase();
  if (value.includes("attendance")) return "attendance";
  if (/(college|branch|class|section)/.test(value)) return "structure";
  return "user";
}

// Boolean check used for conditional logic: `isUserActivity`.
export function isUserActivity(category: ActivityCategory) {
  return category === "user" || category === "structure";
}

export const activityCategoryLabel: Record<ActivityCategory, string> = {
  user: "Account",
  structure: "Setup",
  attendance: "Attendance",
};
