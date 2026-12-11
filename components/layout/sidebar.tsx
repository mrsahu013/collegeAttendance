"use client";


/**
 * Developer note: Layout/shell component (sidebar, topbar, nav).
 * File: components/layout/sidebar.tsx
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fingerprint, LogOut, Menu } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { accountNav, navGroups, roleMeta, type NavItem } from "@/lib/nav";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

// Boolean check used for conditional logic: `isActive`.
function isActive(
  pathname: string,
  currentTab: string | null,
  href: string,
  tab?: string,
) {
  const base = href.split("?")[0];
  if (pathname !== base) return false;
  if (tab) return currentTab === tab;
  return !currentTab || currentTab === "overview";
}

// Helper function `NavLinks`.
function NavLinks({
  items,
  pathname,
  currentTab,
  onNavigate,
}: {
  items: NavItem[];
  pathname: string;
  currentTab: string | null;
  onNavigate?: () => void;
}) {
  return (
    <nav className="space-y-1">
      {items.map((item) => {
        const active = isActive(pathname, currentTab, item.href, item.tab);
        return (
          <Link
            key={item.label}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                : "text-sidebar-foreground/65 hover:bg-white/5 hover:text-sidebar-foreground",
            )}
          >
            <item.icon
              className={cn(
                "size-4 shrink-0",
                active ? "text-sidebar-primary" : "text-sidebar-foreground/45",
              )}
            />
            {item.label}
            {active ? (
              <span className="ml-auto size-1.5 rounded-full bg-sidebar-primary" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

// Helper function `SidebarBody`.
function SidebarBody({
  pathname,
  currentTab,
  onNavigate,
}: {
  pathname: string;
  currentTab: string | null;
  onNavigate?: () => void;
}) {
  const { user } = useAuth();
  if (!user) return null;
  const meta = roleMeta[user.role];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <div
          className={cn(
            "flex size-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg",
            meta.accent,
          )}
        >
          <Fingerprint className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-[0.18em] text-white">COLLEGE</p>
          <p className="text-[9px] tracking-[0.28em] text-sidebar-foreground/45">
            ATTENDANCE
          </p>
        </div>
      </div>

      <div className="mx-4 rounded-xl border border-sidebar-border bg-white/[0.04] p-3">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-sidebar-foreground/40 uppercase">
          {meta.label}
        </p>
        <p className="mt-1 truncate text-sm font-medium text-sidebar-foreground">
          {user.name}
        </p>
        <p className="truncate text-[11px] text-sidebar-foreground/50">
          {user.collegeName}
          {user.branchName ? ` · ${user.branchName}` : ""}
        </p>
      </div>

      <div className="mt-6 flex-1 overflow-y-auto px-4 pb-4">
        {navGroups[user.role].map((group) => (
          <div key={group.label} className="mb-5 last:mb-0">
            <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-sidebar-foreground/35 uppercase">
              {group.label}
            </p>
            <NavLinks
              items={group.items}
              pathname={pathname}
              currentTab={currentTab}
              onNavigate={onNavigate}
            />
          </div>
        ))}

        <p className="mt-6 mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-sidebar-foreground/35 uppercase">
          Account
        </p>
        <nav className="space-y-1">
          {accountNav.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/65 hover:bg-white/5 hover:text-sidebar-foreground",
                )}
              >
                <item.icon
                  className={cn(
                    "size-4",
                    active ? "text-sidebar-primary" : "text-sidebar-foreground/45",
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-sidebar-border p-4">
        <p className="px-1 text-[10px] leading-4 text-sidebar-foreground/35">
          Signed in as {user.username || user.name}
          <br />
          COLLEGE ATTENDANCE · live records
        </p>
      </div>
    </div>
  );
}

// Helper function `Sidebar`.
export function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[272px] border-r border-sidebar-border bg-sidebar lg:block">
      <SidebarBody pathname={pathname} currentTab={currentTab} />
    </aside>
  );
}

// Helper function `MobileSidebar`.
export function MobileSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");
  const [open, setOpen] = React.useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="lg:hidden">
          <Menu className="size-4" />
          <span className="sr-only">Open navigation</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[280px] p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SidebarBody
          pathname={pathname}
          currentTab={currentTab}
          onNavigate={() => setOpen(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

// Helper function `LogoutButton`.
export function LogoutButton() {
  const { logout } = useAuth();
  const router = useRouter();

  return (
    <DropdownMenuItem
      onSelect={() => {
        logout();
        router.replace("/login");
        toast.success("Signed out");
      }}
    >
      <LogOut className="size-4" />
      Sign out
    </DropdownMenuItem>
  );
}
