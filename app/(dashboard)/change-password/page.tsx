"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/change-password/page.tsx
 */
/**
 * Forced password-change screen.
 * After success, refreshes profile and redirects to role home.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { roleHome } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api-client";

// Helper function `ChangePasswordPage`.
export default function ChangePasswordPage() {
  const { user, refreshProfile } = useAuth();
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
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
      toast.success("Password updated. Welcome to COLLEGE ATTENDANCE.");
      router.replace(user ? roleHome[user.role] : "/login");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Create a new password</h1>
              <p className="text-sm text-muted-foreground">
                {user?.mustChangePassword
                  ? "Your account was created with a temporary password. Choose a new one now."
                  : "Set a new password for your account."}
              </p>
            </div>
          </div>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              Save new password
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
