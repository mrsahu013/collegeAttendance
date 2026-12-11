"use client";



/**
 * Developer note: App route / root layout file.
 * File: app/page.tsx
 */
/**
 * Home page (public).
 * Purpose: loading splash that redirects based on auth state.
 * - Signed in  -> roleHome[user.role] (admin/hod/tg/cr/student/parent)
 * - Signed out -> /login
 * Note: all real UI lives in the role dashboards, not here.
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { roleHome, useAuth } from "@/lib/auth-context";

// Helper function `HomePage`.
export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? roleHome[user.role] : "/login");
  }, [loading, user, router]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 text-muted-foreground">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
          <ShieldCheck className="size-7" />
        </div>
        <p className="text-sm font-medium">Opening COLLEGE ATTENDANCE…</p>
      </div>
    </main>
  );
}
