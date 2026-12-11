"use client";


/**
 * Developer note: Layout/shell component (sidebar, topbar, nav).
 * File: components/layout/topbar.tsx
 */
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandMenu } from "@/components/layout/command-menu";
import { MobileSidebar } from "@/components/layout/sidebar";
import { NotificationsMenu } from "@/components/layout/notifications-menu";
import { UserMenu } from "@/components/layout/user-menu";
import { useAuth } from "@/lib/auth-context";
import { roleMeta } from "@/lib/nav";

// Mapper/formatter: converts data into a display or app shape: `Topbar`.
export function Topbar() {
  const { user } = useAuth();
  if (!user) return null;
  const meta = roleMeta[user.role];

  return (
    <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <MobileSidebar />

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{meta.label} workspace</p>
          <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
            {meta.description}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <CommandMenu />
          <ThemeToggle />
          <NotificationsMenu />
          <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
