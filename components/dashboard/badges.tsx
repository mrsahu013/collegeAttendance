"use client";

/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/badges.tsx
 */

import { Badge } from "@/components/ui/badge";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { cn } from "@/lib/utils";

const bandStyle = {
  excellent: { variant: "success" as const, label: "excellent" },
  good: { variant: "warning" as const, label: "good" },
  low: { variant: "warning" as const, label: "low" },
  critical: { variant: "destructive" as const, label: "critical" },
};

// Helper function `AttendanceBadge`.
export function AttendanceBadge({
  value,
  className,
  showLabel = false,
}: {
  value: number;
  className?: string;
  showLabel?: boolean;
}) {
  const { settings } = usePlatformSettings();
  // Bands use admin-controlled thresholds from the Control tab.
  const band =
    value >= settings.attendanceExcellent
      ? "excellent"
      : value >= settings.attendanceAlert
        ? "good"
        : value >= settings.attendanceMinimum
          ? "low"
          : "critical";
  const style = bandStyle[band];

  return (
    <Badge variant={style.variant} className={cn("tabular-nums", className)}>
      {Math.round(value)}%{showLabel ? ` · ${style.label}` : ""}
    </Badge>
  );
}

// Helper function `StatusBadge`.
export function StatusBadge({ status }: { status: "active" | "inactive" }) {
  return (
    <Badge variant={status === "active" ? "success" : "secondary"}>
      <span
        className={cn(
          "size-1.5 rounded-full",
          status === "active" ? "bg-emerald-500" : "bg-muted-foreground",
        )}
      />
      {status === "active" ? "Active" : "Inactive"}
    </Badge>
  );
}

// Helper function `RoleBadge`.
export function RoleBadge({ role }: { role: string }) {
  const labels: Record<string, string> = {
    admin: "Admin",
    hod: "HOD",
    tg: "TG",
    cr: "CR",
    student: "Student",
  };
  const variants: Record<string, "default" | "secondary" | "success" | "warning"> = {
    admin: "default",
    hod: "secondary",
    tg: "success",
    cr: "warning",
    student: "secondary",
  };
  return <Badge variant={variants[role] ?? "secondary"}>{labels[role] ?? role}</Badge>;
}
