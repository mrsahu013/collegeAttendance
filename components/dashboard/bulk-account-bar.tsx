"use client";


/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/bulk-account-bar.tsx
 */
import * as React from "react";
import { CheckCheck, Loader2, Trash2, UserCheck, UserX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type BulkAccountAction = "activate" | "deactivate" | "resetPassword" | "delete";

// Helper function `BulkAccountBar`.
export function BulkAccountBar({
  count,
  onAction,
  onClear,
  includeReset = false,
}: {
  count: number;
  onAction: (action: BulkAccountAction, password?: string) => Promise<void>;
  onClear: () => void;
  includeReset?: boolean;
}) {
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState<BulkAccountAction | null>(null);

  if (count === 0) return null;

  const run = async (action: BulkAccountAction) => {
    setPending(action);
    try {
      await onAction(action, password);
      setPassword("");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2">
      <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold">
        <CheckCheck className="size-3.5 text-primary" />
        {count} selected
      </span>
      <Button size="sm" variant="outline" disabled={pending !== null} onClick={() => run("activate")}>
        <UserCheck className="size-3.5" />
        Activate
        {pending === "activate" ? <Loader2 className="size-3 animate-spin" /> : null}
      </Button>
      <Button size="sm" variant="outline" disabled={pending !== null} onClick={() => run("deactivate")}>
        <UserX className="size-3.5" />
        Deactivate
        {pending === "deactivate" ? <Loader2 className="size-3 animate-spin" /> : null}
      </Button>
      {includeReset ? (
        <>
          <Input
            type="text"
            minLength={6}
            className="h-8 w-40 text-xs"
            placeholder="New password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={pending !== null || password.length < 6}
            onClick={() => run("resetPassword")}
          >
            Reset password
            {pending === "resetPassword" ? <Loader2 className="size-3 animate-spin" /> : null}
          </Button>
        </>
      ) : null}
      <Button size="sm" variant="destructive" disabled={pending !== null} onClick={() => run("delete")}>
        <Trash2 className="size-3.5" />
        Delete
        {pending === "delete" ? <Loader2 className="size-3 animate-spin" /> : null}
      </Button>
      <Button size="sm" variant="ghost" onClick={onClear} disabled={pending !== null}>
        Clear
      </Button>
    </div>
  );
}
