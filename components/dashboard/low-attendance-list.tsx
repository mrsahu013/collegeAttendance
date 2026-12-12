/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/low-attendance-list.tsx
 */

import { AlertTriangle } from "lucide-react";

import { AttendanceBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { studentRows } from "@/lib/hooks/analytics";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import type { AttendanceDoc, ClassRoom, Section, Student } from "@/lib/types";

/**
 * Read-only watchlist: students whose attendance is below the alert level,
 * with a separate flag for students below the 60% minimum.
 */
export function LowAttendanceList({
  students,
  attendance,
  sections,
  classes = [],
  threshold,
  limit = 8,
}: {
  students: Student[];
  attendance: AttendanceDoc[];
  sections: Section[];
  classes?: ClassRoom[];
  threshold?: number;
  limit?: number;
}) {
  const { settings } = usePlatformSettings();
  const alertThreshold = threshold ?? settings.attendanceAlert;
  const flagged = studentRows(students, attendance)
    .filter((row) => row.marked > 0 && row.percent < alertThreshold)
    .sort((a, b) => a.percent - b.percent)
    .slice(0, limit);

  const sectionLabel = (section?: Section) => {
    if (!section) return "Unknown section";
    const cls = classes.find((item) => item.id === section.classId);
    return `${cls?.name ?? "Class"} · Sem ${cls?.semester ?? "?"} · Section ${section.name}`;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="size-4 text-amber-500" />
          Low attendance watchlist
        </CardTitle>
        <CardDescription>
          Alert below {alertThreshold}% · minimum attendance is {settings.attendanceMinimum}%.
          Follow up with the CR and the assigned TG.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {flagged.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            title="No students below the threshold"
            description="Every student with marked attendance is at or above the target."
          />
        ) : (
          <ul className="divide-y">
            {flagged.map((row) => (
              <li
                key={row.student.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {row.student.name}{" "}
                    <span className="font-normal text-muted-foreground">
                      · {row.student.rollNumber}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {sectionLabel(sections.find((section) => section.id === row.student.sectionId))}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-muted-foreground">
                    {row.present + row.late}/{row.marked} days
                  </span>
                  <AttendanceBadge value={row.percent} showLabel />
                  {row.percent < settings.attendanceMinimum ? (
                    <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-600">
                      below minimum
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
