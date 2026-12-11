"use client";


/**
 * Developer note: Chart component for dashboards.
 * File: components/charts/attendance-trend.tsx
 */
import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { TrendPoint } from "@/lib/types";

// Helper function `AttendanceTrendChart`.
export function AttendanceTrendChart({
  data,
  height = 280,
}: {
  data: TrendPoint[];
  height?: number;
}) {
  const gradientId = `attendance-${useId().replace(/:/g, "")}`;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="month"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
          interval={2}
          dy={8}
        />
        <YAxis
          domain={[0, 100]}
          tickLine={false}
          axisLine={false}
          width={44}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          tickFormatter={(value: number) => `${value}%`}
        />
        <Tooltip
          cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
          contentStyle={{
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            color: "var(--popover-foreground)",
            fontSize: 12,
            boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)",
          }}
          labelStyle={{ color: "var(--muted-foreground)", marginBottom: 4 }}
          formatter={(value, name) => [
            `${Number(value).toFixed(1)}%`,
            name === "target" ? "Target" : "Attendance",
          ]}
        />
        <Area
          type="monotone"
          dataKey="attendance"
          stroke="var(--chart-1)"
          strokeWidth={2.5}
          fill={`url(#${gradientId})`}
          activeDot={{ r: 4, strokeWidth: 2 }}
        />
        <Area
          type="monotone"
          dataKey="target"
          stroke="var(--muted-foreground)"
          strokeWidth={1.5}
          strokeDasharray="5 5"
          fill="none"
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
