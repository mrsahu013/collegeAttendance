"use client";

import * as React from "react";
import { Clock3, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { usePeriods } from "@/lib/hooks/use-periods";
import type { Period, Section } from "@/lib/types";

export function PeriodManager({ sections }: { sections: Section[] }) {
  const [sectionId, setSectionId] = React.useState(sections[0]?.id ?? "");
  const [form, setForm] = React.useState({ name: "", code: "", order: 1 });
  const [submitting, setSubmitting] = React.useState(false);
  const [deleting, setDeleting] = React.useState<Period | null>(null);
  const periods = usePeriods(sectionId || null);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/periods", {
        method: "POST",
        body: JSON.stringify({ sectionId, ...form }),
      });
      toast.success("Timetable period added");
      setForm({ name: "", code: "", order: form.order + 1 });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add period.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock3 className="size-4 text-primary" />
          Timetable periods
        </CardTitle>
        <CardDescription>
          Define periods for a section. CRs can then mark a separate shared sheet per
          period; the full-day sheet still works.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-w-sm space-y-2">
          <Label>Section</Label>
          <Select value={sectionId} onValueChange={setSectionId}>
            <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
            <SelectContent>
              {sections.map((section) => (
                <SelectItem key={section.id} value={section.id}>{section.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {sections.length === 0 ? (
          <p className="text-xs text-muted-foreground">Create a section first.</p>
        ) : (
          <>
            <form onSubmit={add} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[160px] flex-1 space-y-2">
                <Label htmlFor="period-name">Period name</Label>
                <Input
                  id="period-name"
                  required
                  placeholder="e.g. Period 1"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>
              <div className="w-32 space-y-2">
                <Label htmlFor="period-code">Code</Label>
                <Input
                  id="period-code"
                  placeholder="p1"
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              </div>
              <div className="w-20 space-y-2">
                <Label htmlFor="period-order">Order</Label>
                <Input
                  id="period-order"
                  type="number"
                  min={1}
                  value={form.order}
                  onChange={(event) => setForm({ ...form, order: Number(event.target.value) || 1 })}
                />
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                Add period
              </Button>
            </form>

            <div className="space-y-2">
              {(periods.data ?? []).length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                  No periods configured for this section.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border px-3">
                  {(periods.data ?? []).map((period) => (
                    <li key={period.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-sm">
                        <span className="font-medium">{period.name}</span>{" "}
                        <span className="text-[11px] text-muted-foreground">{period.code} · #{period.order}</span>
                      </span>
                      <Button variant="ghost" size="icon" onClick={() => setDeleting(period)}>
                        <Trash2 className="size-4 text-rose-600" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </CardContent>
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => (open ? undefined : setDeleting(null))}
        title={`Delete ${deleting?.name ?? "period"}?`}
        description="Existing attendance sessions for this period are kept in history."
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await apiFetch("/api/periods", {
              method: "DELETE",
              body: JSON.stringify({ sectionId: deleting.sectionId, periodId: deleting.code }),
            });
            toast.success("Period removed");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not delete period.");
            throw error;
          }
        }}
      />
    </Card>
  );
}
