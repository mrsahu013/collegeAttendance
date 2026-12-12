"use client";

/**
 * Developer note: Dashboard UI component (Super Admin only).
 * File: components/dashboard/admin-control-panel.tsx
 */

/** Central Control tab: runtime platform settings, data controls and health. */
import * as React from "react";
import { Activity, Download, Loader2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, apiFetchBlob } from "@/lib/api-client";
import { minutesToTime, timeToMinutes, type PlatformSettings } from "@/lib/platform-settings";
import { usePlatformSettings } from "@/lib/platform-settings-context";

interface ControlData {
  counts: Record<string, number>;
  tables: string[];
}

interface HealthData {
  ok: boolean;
  environment: string;
  commit: string | null;
  adminCheck: string;
  supabaseUrlConfigured: boolean;
  supabaseSecretConfigured: boolean;
}

// Helper function `AdminControlPanel`.
export function AdminControlPanel() {
  const { settings, reload } = usePlatformSettings();
  const [form, setForm] = React.useState({
    start: minutesToTime(settings.attendanceStartMinutes),
    end: minutesToTime(settings.attendanceEndMinutes),
    minimum: String(settings.attendanceMinimum),
    alert: String(settings.attendanceAlert),
    excellent: String(settings.attendanceExcellent),
    markingPaused: settings.markingPaused,
    maintenanceBanner: settings.maintenanceBanner,
  });
  const [saving, setSaving] = React.useState(false);
  const [data, setData] = React.useState<ControlData | null>(null);
  const [health, setHealth] = React.useState<HealthData | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setForm({
      start: minutesToTime(settings.attendanceStartMinutes),
      end: minutesToTime(settings.attendanceEndMinutes),
      minimum: String(settings.attendanceMinimum),
      alert: String(settings.attendanceAlert),
      excellent: String(settings.attendanceExcellent),
      markingPaused: settings.markingPaused,
      maintenanceBanner: settings.maintenanceBanner,
    });
  }, [settings]);

  const loadDiagnostics = React.useCallback(async () => {
    setBusy(true);
    try {
      const [control, status] = await Promise.all([
        apiFetch<ControlData>("/api/admin/control-data"),
        apiFetch<HealthData>("/api/health"),
      ]);
      setData(control);
      setHealth(status);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load diagnostics.");
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const start = timeToMinutes(form.start);
    const end = timeToMinutes(form.end);
    if (start === null || end === null || start >= end) {
      toast.error("Enter a valid window, e.g. 08:00 to 15:00 (end must be later).");
      return;
    }
    const patch: Partial<PlatformSettings> = {
      attendanceStartMinutes: start,
      attendanceEndMinutes: end,
      attendanceMinimum: Number(form.minimum),
      attendanceAlert: Number(form.alert),
      attendanceExcellent: Number(form.excellent),
      markingPaused: form.markingPaused,
      maintenanceBanner: form.maintenanceBanner,
    };
    setSaving(true);
    try {
      await apiFetch("/api/admin/settings", { method: "POST", body: JSON.stringify(patch) });
      await reload();
      toast.success("Settings saved — changes are live now.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  const downloadBackup = async () => {
    setBusy(true);
    try {
      const blob = await apiFetchBlob("/api/admin/backup");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `college-attendance-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Backup downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download backup.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4" /> Platform settings
          </CardTitle>
          <CardDescription>
            Saved in Supabase and applied at runtime — no redeploy needed. Changes affect every role immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="control-start">Attendance window start (IST)</Label>
                <Input
                  id="control-start"
                  type="time"
                  value={form.start}
                  onChange={(event) => setForm({ ...form, start: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="control-end">Attendance window end (IST)</Label>
                <Input
                  id="control-end"
                  type="time"
                  value={form.end}
                  onChange={(event) => setForm({ ...form, end: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="control-pause">Attendance marking</Label>
                <label className="flex h-9 items-center gap-2 text-sm">
                  <input
                    id="control-pause"
                    type="checkbox"
                    className="size-4"
                    checked={form.markingPaused}
                    onChange={(event) => setForm({ ...form, markingPaused: event.target.checked })}
                  />
                  Pause marking globally
                </label>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="control-min">Minimum attendance (%)</Label>
                <Input
                  id="control-min"
                  type="number"
                  min={1}
                  max={100}
                  value={form.minimum}
                  onChange={(event) => setForm({ ...form, minimum: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="control-alert">Alert below (%)</Label>
                <Input
                  id="control-alert"
                  type="number"
                  min={1}
                  max={100}
                  value={form.alert}
                  onChange={(event) => setForm({ ...form, alert: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="control-excellent">Excellent at (%)</Label>
                <Input
                  id="control-excellent"
                  type="number"
                  min={1}
                  max={100}
                  value={form.excellent}
                  onChange={(event) => setForm({ ...form, excellent: event.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="control-banner">Maintenance banner (optional)</Label>
              <Textarea
                id="control-banner"
                rows={2}
                maxLength={300}
                placeholder="Shown on every page, e.g. System maintenance tonight 10–11 PM."
                value={form.maintenanceBanner}
                onChange={(event) => setForm({ ...form, maintenanceBanner: event.target.value })}
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              Save settings
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="size-4" /> Data controls
            </CardTitle>
            <CardDescription>Record counts and a full JSON backup of every table.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {data
                ? data.tables.map((table) => (
                    <div key={table} className="rounded-md border px-3 py-2 text-xs">
                      <p className="truncate text-muted-foreground">{table}</p>
                      <p className="text-base font-semibold">{data.counts[table] ?? "—"}</p>
                    </div>
                  ))
                : <p className="text-sm text-muted-foreground">Loading counts…</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void downloadBackup()}>
                <Download className="size-3.5" /> Download backup
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadDiagnostics()}>
                <RefreshCw className="size-3.5" /> Refresh counts
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              To wipe the workspace use Danger zone → Reset. Backups are downloaded to this device only.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4" /> System health
            </CardTitle>
            <CardDescription>Live deployment and Supabase status.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {health ? (
              <>
                <div className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="text-muted-foreground">Status</span>
                  <span className="font-semibold">{health.ok ? "OK" : "Error"}</span>
                </div>
                <div className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="text-muted-foreground">Commit</span>
                  <span className="font-mono text-xs">{health.commit ?? "—"}</span>
                </div>
                <div className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="text-muted-foreground">Environment</span>
                  <span className="font-semibold">{health.environment}</span>
                </div>
                <div className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="text-muted-foreground">Admin check</span>
                  <span className="max-w-48 truncate text-right text-xs">{health.adminCheck}</span>
                </div>
                <div className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="text-muted-foreground">Supabase URL / secret</span>
                  <span className="text-xs">
                    {health.supabaseUrlConfigured ? "OK" : "Missing"} / {health.supabaseSecretConfigured ? "OK" : "Missing"}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">Loading health…</p>
            )}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadDiagnostics()}>
              <RefreshCw className="size-3.5" /> Refresh health
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
