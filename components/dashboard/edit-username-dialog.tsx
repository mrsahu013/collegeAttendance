"use client";


/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/edit-username-dialog.tsx
 */
import * as React from "react";
import { Loader2, UserRoundPen } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api-client";
import type { UserProfile } from "@/lib/types";

/** Change a TG (by HOD) or HOD (by admin) username; login uses the new username. */
export function EditUsernameDialog({
  account,
  roleLabel = "account",
  onOpenChange,
}: {
  account: UserProfile;
  roleLabel?: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [username, setUsername] = React.useState(account.username ?? "");
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{ username: string }>("/api/accounts", {
        method: "PATCH",
        body: JSON.stringify({ uid: account.uid, username }),
      });
      toast.success(`Username updated to ${result.username}`);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update username.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserRoundPen className="size-4" />
            Change username
          </DialogTitle>
          <DialogDescription>
            New login username for {account.name} ({roleLabel}). Sign in with the new
            username after this change.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="new-username">Username</Label>
            <Input
              id="new-username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !username.trim()}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Update username
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
