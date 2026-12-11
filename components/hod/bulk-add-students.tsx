"use client";


/**
 * Developer note: Shared project module.
 * File: components/hod/bulk-add-students.tsx
 */
import * as React from "react";
import { Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiFetch } from "@/lib/api-client";
import type { ClassRoom, Section } from "@/lib/types";

// Helper function `classLabel`.
export function classLabel(cls?: ClassRoom): string {
  if (!cls) return "Unknown class";
  return `${cls.name} · Sem ${cls.semester}`;
}

// Helper function `sectionLabel`.
export function sectionLabel(section: Section, classes: ClassRoom[]): string {
  const cls = classes.find((c) => c.id === section.classId);
  const base = classLabel(cls);
  return `${base} · Section ${section.name}`;
}

interface StudentRow {
  name: string;
  rollNumber: string;
}

// Helper function `BulkAddStudentsDialog`.
export function BulkAddStudentsDialog({
  open,
  onOpenChange,
  sections,
  classes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
  classes: ClassRoom[];
}) {
  const [sectionId, setSectionId] = React.useState("");
  const [batch, setBatch] = React.useState("");
  const [rows, setRows] = React.useState<StudentRow[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [mode, setMode] = React.useState<"manual" | "file">("manual");
  const fileRef = React.useRef<HTMLInputElement>(null);

  const effectiveSectionId = sectionId || sections[0]?.id || "";

  const updateRow = (index: number, field: keyof StudentRow, value: string) => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const addRow = () => setRows((current) => [...current, { name: "", rollNumber: "" }]);
  const removeRow = (index: number) => setRows((current) => current.filter((_, i) => i !== index));

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      const parsed: StudentRow[] = json.map((row) => {
        const keys = Object.keys(row);
        const nameKey = keys.find((k) => k.toLowerCase().includes("name")) ?? keys[0];
        const rollKey = keys.find((k) => /roll|number|reg/i.test(k)) ?? keys[1];
        return {
          name: String(row[nameKey ?? ""] ?? "").trim(),
          rollNumber: String(row[rollKey ?? ""] ?? "").trim(),
        };
      }).filter((r) => r.name || r.rollNumber);

      if (!parsed.length) {
        toast.error("No student rows found in the file. Expected columns: name, rollNumber.");
        return;
      }
      setRows(parsed);
      toast.success(`Loaded ${parsed.length} student row${parsed.length === 1 ? "" : "s"}`);
    } catch {
      toast.error("Could not read file. Use CSV or Excel (.xlsx).");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const validRows = rows.filter((r) => r.name.trim() && r.rollNumber.trim());

  const submit = async () => {
    if (!effectiveSectionId) { toast.error("Select a section."); return; }
    if (!validRows.length) { toast.error("Add at least one student with name and roll number."); return; }

    setSubmitting(true);
    let created = 0;
    const failed: string[] = [];

    for (const row of validRows) {
      try {
        await apiFetch("/api/accounts", {
          method: "POST",
          body: JSON.stringify({
            role: "student",
            sectionId: effectiveSectionId,
            name: row.name.trim(),
            rollNumber: row.rollNumber.trim(),
            batch: batch.trim(),
          }),
        });
        created += 1;
      } catch {
        failed.push(row.rollNumber.trim() || row.name.trim());
      }
    }

    setSubmitting(false);
    if (created) toast.success(`${created} student${created === 1 ? "" : "s"} added`);
    if (failed.length) toast.error(`Failed: ${failed.slice(0, 5).join(", ")}${failed.length > 5 ? "…" : ""}`);
    if (!failed.length) { setRows([]); onOpenChange(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add students in bulk</DialogTitle>
          <DialogDescription>
            Add to a section manually, or upload CSV / Excel (.xlsx) with columns: <strong>name</strong>, <strong>rollNumber</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label>Target section</Label>
          <Select value={effectiveSectionId} onValueChange={setSectionId}>
            <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
            <SelectContent>
              {sections.map((section) => (
                <SelectItem key={section.id} value={section.id}>{sectionLabel(section, classes)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="bulk-batch">Batch</Label>
          <Input
            id="bulk-batch"
            placeholder="e.g. 2025"
            value={batch}
            onChange={(event) => setBatch(event.target.value)}
          />
          <p className="text-[11px] text-muted-foreground">Applied to every student in this upload.</p>
        </div>

        <div className="flex gap-2">
          <Button type="button" variant={mode === "manual" ? "default" : "outline"} size="sm" onClick={() => setMode("manual")}>Manual</Button>
          <Button type="button" variant={mode === "file" ? "default" : "outline"} size="sm" onClick={() => setMode("file")}>
            <Upload className="size-4" /> CSV / Excel
          </Button>
        </div>

        {mode === "file" ? (
          <div className="space-y-2">
            <Input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,.txt"
              onChange={handleFile}
            />
            <p className="text-[11px] text-muted-foreground">
              CSV example: <code>name,rollNumber</code> per row. Excel first sheet, headers: name, rollNumber.
            </p>
          </div>
        ) : null}

        {rows.length > 0 ? (
          <div className="max-h-64 overflow-y-auto rounded-lg border">
            <div className="w-full overflow-x-auto">
                <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Roll number</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <Input value={row.name} onChange={(e) => updateRow(index, "name", e.target.value)} placeholder="Full name" />
                    </TableCell>
                    <TableCell>
                      <Input value={row.rollNumber} onChange={(e) => updateRow(index, "rollNumber", e.target.value)} placeholder="Roll number" />
                    </TableCell>
                    <TableCell>
                      <Button type="button" variant="ghost" size="sm" onClick={() => removeRow(index)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
                </div>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
            No students yet. Add a row or upload a file.
          </p>
        )}

        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          <Plus className="size-4" /> Add row
        </Button>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={submitting || !validRows.length || !effectiveSectionId} onClick={submit}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            Add {validRows.length || ""} student{validRows.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
