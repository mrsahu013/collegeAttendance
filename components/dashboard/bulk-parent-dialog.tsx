"use client";

/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/bulk-parent-dialog.tsx
 */
import * as React from "react";
import { Loader2, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api-client";

interface ParentRow {
  rollNumber: string;
  fatherName: string;
  fatherMobile: string;
}

interface RowResult {
  row: number;
  rollNumber: string;
  ok: boolean;
  student?: { id: string; name: string; sectionId: string; sectionName: string };
  username?: string;
  error?: string;
}

interface BulkResponse {
  ok: boolean;
  checkOnly: boolean;
  results: RowResult[];
}

/** Parse one `rollNumber, fatherName, fatherMobile` row per line. */
function parseRows(text: string): Array<ParentRow | { error: string }> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^roll\s*(number)?\s*[,|\t]/i.test(line))
    .map((line) => {
      const parts = line.split(/[,|\t]/).map((part) => part.trim());
      if (parts.length < 3) return { error: "Expected roll number, father name, father mobile." };
      const [rollNumber, fatherName, fatherMobile] = parts;
      if (!rollNumber || !fatherName || !fatherMobile) {
        return { error: "All three fields are required." };
      }
      return { rollNumber, fatherName, fatherMobile };
    });
}

/** Bulk-add parent accounts after checking each roll number. */
export function BulkParentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [text, setText] = React.useState("");
  const [results, setResults] = React.useState<RowResult[]>([]);
  const [busy, setBusy] = React.useState<"check" | "add" | null>(null);

  const submit = async (checkOnly: boolean) => {
    const parsed = parseRows(text);
    if (parsed.length === 0) {
      toast.error("Enter at least one row.");
      return;
    }
    const localErrors: RowResult[] = [];
    const entries: ParentRow[] = [];
    parsed.forEach((row, index) => {
      if ("error" in row) {
        localErrors.push({ row: index + 1, rollNumber: "", ok: false, error: row.error });
      } else {
        entries.push(row);
      }
    });

    setBusy(checkOnly ? "check" : "add");
    try {
      const response = await apiFetch<BulkResponse>("/api/accounts/parents/bulk", {
        method: "POST",
        body: JSON.stringify({ entries, checkOnly }),
      });
      setResults([...localErrors, ...response.results].sort((a, b) => a.row - b.row));
      const okCount = response.results.filter((result) => result.ok).length;
      if (okCount === 0) toast.error("No roll numbers matched.");
      else if (checkOnly) toast.success(`${okCount} roll number${okCount === 1 ? "" : "s"} found.`);
      else toast.success(`${okCount} parent account${okCount === 1 ? "" : "s"} created.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not process parents.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Bulk add parents</DialogTitle>
          <DialogDescription>
            One row per parent: <strong>roll number, father name, father mobile</strong>.
            The roll number is checked in your assigned sections before an account is created.
            The father&apos;s mobile becomes the parent username and password.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="bulk-parent-rows">Parent rows</Label>
          <Textarea
            id="bulk-parent-rows"
            rows={8}
            spellCheck={false}
            placeholder={"0133CI151186, Ram Kumar Saw, 9876543210\n0133CI151187, Shiv Kumar, 9876543211"}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setResults([]);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Commas, tabs or pipes work as separators. A header line starting with “roll” is ignored.
          </p>
        </div>

        {results.length > 0 ? (
          <div className="max-h-72 overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Roll number</TableHead>
                  <TableHead>Student found</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((result) => (
                  <TableRow key={result.row}>
                    <TableCell>{result.row}</TableCell>
                    <TableCell className="font-mono text-xs">{result.rollNumber || "—"}</TableCell>
                    <TableCell>
                      {result.student
                        ? `${result.student.name} · ${result.student.sectionName}`
                        : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{result.username ?? "—"}</TableCell>
                    <TableCell>
                      {result.ok ? (
                        <Badge variant="secondary">Ready / created</Badge>
                      ) : (
                        <span className="text-xs text-destructive">{result.error}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}

        <DialogFooter className="flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null || !text.trim()}
            onClick={() => void submit(true)}
          >
            {busy === "check" ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            Check roll numbers
          </Button>
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={busy !== null || !text.trim()} onClick={() => void submit(false)}>
            {busy === "add" ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
            Check &amp; add parents
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
