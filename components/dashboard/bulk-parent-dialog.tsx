"use client";

/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/bulk-parent-dialog.tsx
 */
import * as React from "react";
import { FileSpreadsheet, Loader2, Search, Upload, UserPlus } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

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

/** Pick the best matching column name from an uploaded CSV/Excel sheet. */
function pickKey(keys: string[], patterns: RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const found = keys.find((key) => pattern.test(key));
    if (found) return found;
  }
  return undefined;
}

/** Convert a CSV/Excel file into editable `roll, father, mobile` lines. */
async function fileToText(file: File): Promise<string> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  if (!rows.length) return "";

  const keys = Object.keys(rows[0]).map((key) => key.toLowerCase().replace(/[\s_-]+/g, ""));
  const rollKey = pickKey(keys, [/rollnumber/, /roll/, /registration/, /^number$/]);
  const fatherKey = pickKey(keys, [/fathername/, /guardianname/, /parentname/, /father/]);
  const mobileKey = pickKey(keys, [/fathermobile/, /mobile/, /phone/, /contact/]);

  return rows
    .map((row) => {
      const values = Object.keys(row).map((key) => String(row[key] ?? "").trim());
      const lookup = (match?: string) => {
        if (!match) return "";
        const actual = Object.keys(row).find(
          (key) => key.toLowerCase().replace(/[\s_-]+/g, "") === match,
        );
        return actual ? String(row[actual] ?? "").trim() : "";
      };
      const roll = lookup(rollKey) || values[0] || "";
      const father = lookup(fatherKey) || values[1] || "";
      const mobile = lookup(mobileKey) || values[2] || "";
      return `${roll},${father},${mobile}`;
    })
    .filter((line) => line.replace(/[,]/g, "").trim().length > 0)
    .join("\n");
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
  const [mode, setMode] = React.useState<"paste" | "file">("paste");
  const [fileName, setFileName] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement>(null);

  const loadFile = async (file: File) => {
    try {
      const loaded = await fileToText(file);
      if (!loaded) {
        toast.error("No rows found in the file.");
        return;
      }
      const count = loaded.split("\n").length;
      setText(loaded);
      setResults([]);
      setFileName(file.name);
      setMode("paste");
      toast.success(`Loaded ${count} row${count === 1 ? "" : "s"} from ${file.name}. Check them before adding.`);
    } catch {
      toast.error("Could not read the file. Use CSV or Excel (.xlsx/.xls).");
    }
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) await loadFile(file);
    event.target.value = "";
  };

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
            Paste rows or upload a CSV/Excel file with <strong>roll number, father name,
            father mobile</strong> columns. The roll number is checked in your assigned
            sections before an account is created. The father&apos;s mobile becomes the
            parent username and password.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "paste" ? "default" : "outline"}
            onClick={() => setMode("paste")}
          >
            Paste rows
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "file" ? "default" : "outline"}
            onClick={() => setMode("file")}
          >
            <FileSpreadsheet className="size-3.5" />
            Upload CSV / Excel
          </Button>
        </div>

        {mode === "file" ? (
          <div
            className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (file) void loadFile(file);
            }}
          >
            <Upload className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Drop a CSV or Excel file here</p>
            <p className="text-xs text-muted-foreground">
              Columns: roll number, father name, father mobile. The file is loaded into the editor below.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(event) => void handleFile(event)}
            />
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              Choose file
            </Button>
            {fileName ? <p className="text-xs text-muted-foreground">Last file: {fileName}</p> : null}
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="bulk-parent-rows">Parent rows {fileName ? `· from ${fileName}` : ""}</Label>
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
            Uploaded files are shown here so you can edit them before checking/adding.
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
