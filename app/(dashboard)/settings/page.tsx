"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/settings/page.tsx
 */
/**
 * Settings page - theme, password change, sign out.
 * Password update posts to /api/account/password.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api-client";
import { useTheme } from "next-themes";

// Helper function `SettingsPage`.
export default function SettingsPage() {
  const { user, logout, refreshProfile } = useAuth();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [password, setPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch<{ ok: boolean }>("/api/account/password", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      await refreshProfile();
      setPassword("");
      toast.success("Password updated. Sign in with it next time.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update password.");
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    await logout();
    router.replace("/login");
  };

  if (!user) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">Sign in required.</CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Account" title="Settings" description="Theme, account security and sign-out." />

      <Card>
        <CardHeader>
          <CardTitle>Theme</CardTitle>
          <CardDescription>Switch between light and dark mode.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          >
            Switch to {resolvedTheme === "dark" ? "light" : "dark"} mode
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Use a strong password of at least 6 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="max-w-sm space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              Update password
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Session</CardTitle>
          <CardDescription>Sign out of this device on the COLLEGE ATTENDANCE workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={signOut}>
            <LogOut className="size-4" />
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
