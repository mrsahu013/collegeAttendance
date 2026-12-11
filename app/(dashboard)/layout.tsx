"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/layout.tsx
 */
/**
 * Auth guard + shell for all protected dashboard routes.
 * Runs before every /admin, /hod, /tg, /cr, /student, /parent page.
 * Rules: no user -> /login; wrong role -> own roleHome;
 *        mustChangePassword -> /change-password.
 * Renders DashboardShell (sidebar/topbar) when access is allowed.
 */
import { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Fingerprint, Loader2 } from "lucide-react";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { roleHome, useAuth } from "@/lib/auth-context";
import type { Role } from "@/lib/types";

// Helper function `roleForPath`.
const roleForPath = (pathname: string): Role | null => {
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/hod")) return "hod";
  if (pathname.startsWith("/tg")) return "tg";
  if (pathname.startsWith("/cr")) return "cr";
  if (pathname.startsWith("/student")) return "student";
  return null;
};

// Helper function `DashboardLayout`.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const required = roleForPath(pathname);
  const allowed = !required || (user?.role === required);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (required && user.role !== required) {
      router.replace(roleHome[user.role]);
      return;
    }
    // NOTE: forced password change disabled — users may change voluntarily at /change-password.
  }, [loading, user, required, router, pathname]);

  if (loading || !user || !allowed) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-muted-foreground">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Fingerprint className="size-6" />
          </div>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Loader2 className="size-4 animate-spin" />
            Loading your workspace…
          </p>
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
          Loading…
        </div>
      }
    >
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}
