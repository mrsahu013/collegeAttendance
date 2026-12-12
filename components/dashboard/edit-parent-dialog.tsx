"use client";

/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/edit-parent-dialog.tsx
 */
import * as React from "react";
import { Loader2 } from "lucide-react";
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
import type { Student, UserProfile } from "@/lib/types";

/** Edit a parent's display name and mobile number (login username/password). */
export function EditParentDialog({
  parent,
  student,
  onOpenChange,
}: {
  parent: UserProfile;
  student?: Student;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = React.useState(parent.name);
  const [mobile, setMobile] = React.useState(parent.username);
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{ ok: boolean }>("/api/accounts", {
        method: "PATCH",
        body: JSON.stringify({
          parentProfile: true,
          uid: parent.uid,
          name: name.trim(),
          mobile: mobile.replace(/[\s-]/g, "").trim(),
        }),
      });
      if (result.ok) {
        toast.success("Parent updated");
        onOpenChange(false);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update parent.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update parent</DialogTitle>
          <DialogDescription>
            {student
              ? `Linked to ${student.rollNumber} · ${student.name}`
              : "Change the parent's name and mobile number."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-parent-name">Father / guardian name</Label>
            <Input
              id="edit-parent-name"
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-parent-mobile">Father mobile number</Label>
            <Input
              id="edit-parent-mobile"
              required
              inputMode="numeric"
              pattern="[0-9]{10,15}"
              value={mobile}
              onChange={(event) => setMobile(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              This is the parent&apos;s username and password.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
