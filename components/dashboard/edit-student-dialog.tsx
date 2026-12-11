"use client";


/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/edit-student-dialog.tsx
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
import type { Student } from "@/lib/types";

/**
 * Shared student edit dialog for HOD and TG dashboards.
 * rollNumber == username, so renaming the roll keeps the student id stable
 * and attendance already marked is preserved.
 */
export function EditStudentDialog({
  student,
  onOpenChange,
}: {
  student: Student;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = React.useState(student.name);
  const [rollNumber, setRollNumber] = React.useState(student.rollNumber);
  const [submitting, setSubmitting] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{
        ok: boolean;
        username: string;
        initialPassword: string | null;
      }>("/api/students", {
        method: "PATCH",
        body: JSON.stringify({ studentId: student.id, name, rollNumber }),
      });
      if (result.initialPassword) {
        toast.success(
          `Updated · login ${result.username} / ${result.initialPassword}`,
        );
      } else {
        toast.success("Student updated");
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update student.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit student</DialogTitle>
          <DialogDescription>
            Changing the roll number changes the username. If the student still
            uses the generated password, it is reset to the new roll number.
            Attendance already marked is preserved.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-student-name">Full name</Label>
            <Input
              id="edit-student-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-student-roll">Roll number</Label>
            <Input
              id="edit-student-roll"
              required
              value={rollNumber}
              onChange={(event) => setRollNumber(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim() || !rollNumber.trim()}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
