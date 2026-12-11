"use client";


/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/create-parent-dialog.tsx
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/api-client";
import { AutoUsernameField } from "@/components/dashboard/auto-username-field";
import type { Student } from "@/lib/types";

/** Creates a read-only login linked to one student. */
export function CreateParentDialog({
  open,
  onOpenChange,
  students,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  students: Student[];
}) {
  const [form, setForm] = React.useState({
    linkedStudentId: "",
    name: "",
    username: "",
    password: "",
  });
  const [submitting, setSubmitting] = React.useState(false);
  const generatedUsernameRef = React.useRef("");
  const handleUsername = React.useCallback((username: string) => {
    const previous = generatedUsernameRef.current;
    generatedUsernameRef.current = username;
    setForm((current) => ({
      ...current,
      username,
      password:
        !current.password || current.password === previous
          ? username
          : current.password,
    }));
  }, []);
  const studentId = form.linkedStudentId || students[0]?.id || "";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{ username: string }>("/api/accounts", {
        method: "POST",
        body: JSON.stringify({ ...form, linkedStudentId: studentId, role: "parent" }),
      });
      toast.success(`Parent account created · username ${result.username}`);
      setForm({ linkedStudentId: "", name: "", username: "", password: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create parent account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add parent / guardian</DialogTitle>
          <DialogDescription>
            The account can only read the linked child&apos;s attendance — never edit it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Child</Label>
            <Select
              value={studentId}
              onValueChange={(value) => setForm({ ...form, linkedStudentId: value })}
            >
              <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
              <SelectContent>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.rollNumber} · {student.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="parent-name">Full name</Label>
            <Input
              id="parent-name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <AutoUsernameField
                active={open}
                role="parent"
                sectionId={students.find((student) => student.id === studentId)?.sectionId}
                value={form.username}
                onValueChange={handleUsername}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="parent-password">Password</Label>
              <Input
                id="parent-password"
                type="text"
                minLength={6}
                required
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !studentId || !form.username}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create parent account
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
