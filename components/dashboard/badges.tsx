import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function AttendanceBadge({
  value,
  className,
  showLabel = false,
}: {
  value: number;
  className?: string;
  showLabel?: boolean;
}) {
  const variant = value >= 85 ? "success" : value >= 75 ? "warning" : "destructive";
  const label = value >= 85 ? "Healthy" : value >= 75 ? "Watch" : "Shortage";

  return (
    <Badge variant={variant} className={cn("tabular-nums", className)}>
      {Math.round(value)}%{showLabel ? ` · ${label}` : ""}
    </Badge>
  );
}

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
