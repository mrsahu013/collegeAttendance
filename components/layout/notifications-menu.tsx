"use client";


/**
 * Developer note: Layout/shell component (sidebar, topbar, nav).
 * File: components/layout/notifications-menu.tsx
 */
import * as React from "react";
import { Bell, BellOff, CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth-context";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { cn } from "@/lib/utils";

const toneDot: Record<string, string> = {
  default: "bg-primary",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
};

// Helper function `NotificationsMenu`.
export function NotificationsMenu() {
  const { user } = useAuth();
  const { data, loading } = useNotifications(user);
  const [readIds, setReadIds] = React.useState<string[]>([]);

  const items = React.useMemo(
    () => (data ?? []).map((item) => ({ ...item, read: readIds.includes(item.id) })),
    [data, readIds],
  );
  const unread = items.filter((item) => !item.read).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
              {unread}
            </span>
          ) : null}
          <span className="sr-only">Notifications</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notifications</p>
            <p className="text-[11px] text-muted-foreground">
              {loading
                ? "Loading…"
                : `${unread} unread update${unread === 1 ? "" : "s"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReadIds(items.map((item) => item.id))}
            disabled={unread === 0}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline disabled:opacity-40"
          >
            <CheckCheck className="size-3.5" />
            Mark all read
          </button>
        </div>
        <DropdownMenuSeparator className="mx-0 my-0" />
        <div className="max-h-[360px] overflow-y-auto">
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <BellOff className="size-5 text-muted-foreground" />
              <p className="text-sm font-medium">No notifications yet</p>
              <p className="text-[11px] leading-4 text-muted-foreground">
                Attendance changes and account updates will appear here.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setReadIds((current) =>
                    current.includes(item.id) ? current : [...current, item.id],
                  )
                }
                className={cn(
                  "flex w-full gap-3 border-b px-4 py-3 text-left transition-colors last:border-0 hover:bg-accent/60",
                  !item.read && "bg-primary/[0.03]",
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    toneDot[item.tone],
                    item.read && "opacity-30",
                  )}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {item.body}
                  </span>
                  <span className="mt-1 block text-[10px] text-muted-foreground">
                    {item.at}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
