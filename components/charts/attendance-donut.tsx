"use client";


/**
 * Developer note: Chart component for dashboards.
 * File: components/charts/attendance-donut.tsx
 */
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

// Helper function `AttendanceDonut`.
export function AttendanceDonut({
  data,
  total,
  label = "Average",
  height = 220,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  total: string;
  label?: string;
  height?: number;
}) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="var(--card)"
            strokeWidth={3}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              color: "var(--popover-foreground)",
              fontSize: 12,
              boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)",
            }}
            formatter={(value, name) => [`${value}%`, name]}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-2xl font-semibold tracking-tight">{total}</p>
        <p className="text-[11px] text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
