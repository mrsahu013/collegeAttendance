"use client";


/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/create-student-dialog.tsx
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
import type { Section } from "@/lib/types";

// Mutation helper: `CreateStudentDialog` performs a write/change.
export function CreateStudentDialog({
  open,
  onOpenChange,
  sections,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
}) {
  const [form, setForm] = React.useState({ sectionId: "", name: "", rollNumber: "", batch: "" });
  const [submitting, setSubmitting] = React.useState(false);
  const sectionId = form.sectionId || sections[0]?.id || "";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{
        ok: boolean;
        uid: string;
        username: string;
        initialPassword: string;
      }>("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          role: "student",
          sectionId,
          name: form.name,
          rollNumber: form.rollNumber,
          batch: form.batch,
        }),
      });
      toast.success(`Student created with username ${result.username}`);
      setForm({ sectionId: "", name: "", rollNumber: "", batch: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create student.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add student</DialogTitle>
          <DialogDescription>The initial password equals the roll number (padded to six characters).</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Section</Label>
            <Select value={sectionId} onValueChange={(value) => setForm({ ...form, sectionId: value })}>
              <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
              <SelectContent>
                {sections.map((section) => (
                  <SelectItem key={section.id} value={section.id}>{section.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="student-name">Full name</Label>
              <Input id="student-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-roll">Roll number</Label>
              <Input id="student-roll" required value={form.rollNumber} onChange={(event) => setForm({ ...form, rollNumber: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-batch">Batch</Label>
              <Input id="student-batch" placeholder="e.g. 2025" value={form.batch} onChange={(event) => setForm({ ...form, batch: event.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !sectionId || !form.name || !form.rollNumber}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create student
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Mutation helper: `CreateCrDialog` performs a write/change.
export function CreateCrDialog({
  open,
  onOpenChange,
  sections,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
}) {
  const [form, setForm] = React.useState({
    sectionId: "",
    name: "",
    username: "",
    password: "",
    rollNumber: "",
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
  const sectionId = form.sectionId || sections[0]?.id || "";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await apiFetch<{ ok: boolean; uid: string; username: string }>("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          role: "cr",
          sectionId,
          name: form.name,
          username: form.username,
          password: form.password,
          rollNumber: form.rollNumber,
        }),
      });
      toast.success(`CR created with username ${result.username}`);
      setForm({ sectionId: "", name: "", username: "", password: "", rollNumber: "" });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create CR.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create CR</DialogTitle>
          <DialogDescription>CRs mark shared section attendance without separate approval.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Section</Label>
            <Select value={sectionId} onValueChange={(value) => setForm({ ...form, sectionId: value })}>
              <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
              <SelectContent>
                {sections.map((section) => (
                  <SelectItem key={section.id} value={section.id}>{section.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cr-name">Full name</Label>
              <Input id="cr-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cr-roll">Roll number</Label>
              <Input id="cr-roll" required value={form.rollNumber} onChange={(event) => setForm({ ...form, rollNumber: event.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <AutoUsernameField
                active={open}
                role="cr"
                sectionId={sectionId}
                value={form.username}
                onValueChange={handleUsername}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cr-password">Password</Label>
              <Input id="cr-password" required type="text" minLength={6} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !sectionId || !form.name || !form.rollNumber || !form.username || !form.password}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Create CR
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
