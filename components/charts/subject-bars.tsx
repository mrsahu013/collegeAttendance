"use client";


/**
 * Developer note: Chart component for dashboards.
 * File: components/charts/subject-bars.tsx
 */
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { SubjectAttendance } from "@/lib/types";

// Helper function `SubjectBars`.
export function SubjectBars({
  data,
  height = 260,
}: {
  data: SubjectAttendance[];
  height?: number;
}) {
  const rows = data.map((subject) => ({
    ...subject,
    short: subject.subject.length > 20 ? `${subject.subject.slice(0, 19)}…` : subject.subject,
    percent: Math.round((subject.present / subject.total) * 100),
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={rows}
        layout="vertical"
        margin={{ top: 4, right: 36, left: 4, bottom: 0 }}
      >
        <XAxis type="number" domain={[0, 100]} hide />
        <YAxis
          type="category"
          dataKey="short"
          width={132}
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.4 }}
          contentStyle={{
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            color: "var(--popover-foreground)",
            fontSize: 12,
            boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)",
          }}
          formatter={(value) => [`${value}%`, "Attendance"]}
        />
        <Bar dataKey="percent" radius={[0, 6, 6, 0]} barSize={16}>
          {rows.map((row) => (
            <Cell
              key={row.code}
              fill={
                row.percent >= 85
                  ? "var(--chart-2)"
                  : row.percent >= 75
                    ? "var(--chart-3)"
                    : "var(--chart-4)"
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
