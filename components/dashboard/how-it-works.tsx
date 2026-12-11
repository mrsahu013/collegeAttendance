/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/how-it-works.tsx
 */

import {
  ClipboardCheck,
  FileBarChart,
  GraduationCap,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const steps = [
  {
    step: "01",
    role: "Super Admin",
    title: "Set up the campus",
    description: "Creates colleges, branches and one HOD account per branch.",
    icon: ShieldCheck,
    accent: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  },
  {
    step: "02",
    role: "HOD",
    title: "Build the department",
    description: "Adds Teachers (TG), sections with semester, and students.",
    icon: UserCog,
    accent: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  {
    step: "03",
    role: "TG + CR",
    title: "Run daily attendance",
    description: "TG supervises sections; CRs update one shared sheet per section.",
    icon: Users,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    step: "04",
    role: "Everyone",
    title: "Read the same live record",
    description: "Students, TG, HOD and Admin see reports update in real time.",
    icon: FileBarChart,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
] as const;

// Helper function `HowItWorks`.
export function HowItWorks() {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <GraduationCap className="size-4 text-primary" />
          How COLLEGE ATTENDANCE fits together
        </CardTitle>
        <CardDescription>
          One hierarchy, one shared attendance record per section. Follow the four
          steps below to explain the whole platform.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/40 px-3 py-2 text-[11px] font-medium">
          {["College", "Branch", "HOD", "TG", "CR", "Student"].map((node, index) => (
            <span key={node} className="flex items-center gap-1.5">
              <span className="rounded-md bg-background px-2 py-0.5 shadow-sm">{node}</span>
              {index < 5 ? <span className="text-muted-foreground">→</span> : null}
            </span>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map((item) => (
            <div key={item.step} className="relative rounded-xl border p-3">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg",
                    item.accent,
                  )}
                >
                  <item.icon className="size-4" />
                </span>
                <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  {item.step} · {item.role}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground">
          <ClipboardCheck className="size-3.5 shrink-0 text-primary" />
          Admins see account and setup work under <span className="font-medium text-foreground">User activity</span>;
          attendance reports stay with <span className="font-medium text-foreground">HOD, TG and CR</span>.
        </p>
      </CardContent>
    </Card>
  );
}
