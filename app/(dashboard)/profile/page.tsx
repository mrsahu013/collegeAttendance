"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/profile/page.tsx
 */
/**
 * Profile page - displays the current SessionUser fields.
 * Batch appears because toSessionUser() maps users/{uid}.batch.
 */
import { Mail, UserRound } from "lucide-react";

import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { cleanSectionLabel } from "@/lib/utils";

// Helper function `ProfilePage`.
export default function ProfilePage() {
  const { user } = useAuth();

  if (!user) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">Sign in required.</CardContent>
      </Card>
    );
  }

  const sectionDisplay = cleanSectionLabel(user.sectionName);

  const details = [
    { label: "Full name", value: user.name },
    { label: "Username", value: user.username || "—" },
    { label: "Email", value: user.email },
    { label: "Role", value: user.title ?? user.role },
    { label: "Status", value: user.status === "active" ? "Active" : "Inactive" },
    { label: "College", value: user.collegeName ?? "—" },
    { label: "Branch", value: user.branchName ?? "—" },
    { label: "Class / section", value: sectionDisplay },
    { label: "Roll number", value: user.rollNumber ?? "—" },
    { label: "Batch", value: user.batch ?? "—" },
  ];

  // Admin has no college/branch/class attached; TG and HOD have no class/roll.
  const hiddenLabels =
    user.role === "admin"
      ? ["College", "Branch", "Class / section", "Roll number", "Batch"]
      : user.role === "tg" || user.role === "hod"
        ? ["Class / section", "Roll number", "Batch"]
        : [];
  const visibleDetails = details.filter((detail) => !hiddenLabels.includes(detail.label));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Account" title="Your profile" description="Your live identity in the attendance platform." />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="size-4" />
            {user.name}
          </CardTitle>
          <CardDescription>{user.title}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {visibleDetails.map((detail) => (
              <div key={detail.label} className="rounded-lg border p-3">
                <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{detail.label}</p>
                <p className="mt-1 text-sm font-medium">{detail.value}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-lg border p-3 text-xs text-muted-foreground">
            <Mail className="size-4" />
            <span>
              <span className="font-medium text-foreground">Sign-in identifier: </span>
              {user.email || (user.username ? `${user.username}@sahu.invalid` : "—")}
            </span>
          </div>
          {!user.mustChangePassword ? null : (
            <p className="rounded-lg border border-amber-200 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
              Your password was changed recently. If you still use the default account password, update it below.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
