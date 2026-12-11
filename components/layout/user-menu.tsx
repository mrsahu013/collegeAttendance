"use client";


/**
 * Developer note: Layout/shell component (sidebar, topbar, nav).
 * File: components/layout/user-menu.tsx
 */
import Link from "next/link";
import { Settings, UserRound } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogoutButton } from "@/components/layout/sidebar";
import { useAuth } from "@/lib/auth-context";
import { roleMeta } from "@/lib/nav";
import { initials } from "@/lib/utils";

// React hook `UserMenu` (state/lifecycle logic).
export function UserMenu() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-full border p-0.5 pr-2 transition-colors hover:bg-accent"
        >
          <Avatar className="size-8">
            <AvatarFallback className="bg-primary text-[11px] text-primary-foreground">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden text-left sm:block">
            <span className="block max-w-28 truncate text-xs font-semibold">
              {user.name}
            </span>
            <span className="block text-[10px] text-muted-foreground">
              {roleMeta[user.role].short}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-sm font-semibold">{user.name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {user.collegeName}
            {user.branchName ? ` · ${user.branchName}` : ""}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserRound className="size-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings className="size-4" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <LogoutButton />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
