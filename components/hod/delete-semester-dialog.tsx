"use client";


/**
 * Developer note: Shared project module.
 * File: components/hod/delete-semester-dialog.tsx
 */
import * as React from "react";
import { Loader2, Trash2 } from "lucide-react";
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

// Mutation helper: `DeleteSemesterDialog` performs a write/change.
export function DeleteSemesterDialog({
  semester,
  onOpenChange,
}: {
  semester: number | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const expected = `DELETE SEMESTER ${semester ?? ""}`;

  return (
    <Dialog open={semester !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Trash2 className="size-4" />
            Delete semester {semester} data
          </DialogTitle>
          <DialogDescription>
            Attendance and history for Semester {semester} will be archived and removed
            from live reports. This cannot be undone from the dashboard.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (semester === null) return;
            setBusy(true);
            try {
              const result = await apiFetch<{ deleted: number }>(
                "/api/attendance/semester",
                {
                  method: "DELETE",
                  body: JSON.stringify({ semester, confirm: expected }),
                },
              );
              toast.success(`${result.deleted} sessions archived and removed`);
              onOpenChange(false);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not delete data.");
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="semester-confirm">
              Type <span className="font-mono font-semibold">{expected}</span>
            </Label>
            <Input
              id="semester-confirm"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={expected}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={busy || text !== expected}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Delete data
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
