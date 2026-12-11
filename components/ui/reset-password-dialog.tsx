"use client";


/**
 * Developer note: Reusable UI primitive (button, dialog, table, input, etc.).
 * File: components/ui/reset-password-dialog.tsx
 */
import * as React from "react";
import { KeyRound, Loader2 } from "lucide-react";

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

// Helper function `ResetPasswordDialog`.
export function ResetPasswordDialog({
  open,
  onOpenChange,
  targetName,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetName?: string;
  onSubmit: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit(password);
      onOpenChange(false);
    } catch {
      // Caller surfaces the error message.
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <KeyRound className="size-5" />
          </div>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            Set a new password{targetName ? ` for ${targetName}` : ""}. Share it with the
            account holder and ask them to change it after signing in.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="reset-password">New password</Label>
            <Input
              id="reset-password"
              type="text"
              minLength={6}
              required
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 6 characters"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || password.length < 6}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Reset password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
