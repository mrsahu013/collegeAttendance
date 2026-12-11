"use client";



/**
 * Developer note: App route / root layout file.
 * File: app/login/page.tsx
 */
/**
 * Login page (public).
 * Flow:
 *  1. Read username/roll/email + password.
 *  2. Build email directly for normal users (fast path).
 *  3. Fallback to /api/auth/resolve for admin / changed-email accounts.
 *  4. Firebase signInWithEmailAndPassword, then redirect to roleHome.
 * Files used: lib/auth-context.tsx, lib/firebase/client.ts, api/auth/resolve.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { roleHome, useAuth } from "@/lib/auth-context";

const highlights = [
  { icon: Building2, label: "Multi-college", value: "Any campus" },
  { icon: Users, label: "Shared CR records", value: "Live" },
  { icon: BarChart3, label: "Analytics", value: "Role-based" },
];

const features = [
  "Shared CR attendance",
  "Live analytics",
  "Role-based access",
  "Attendance history",
];

// Helper function `LoginPage`.
export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) {
      router.replace(roleHome[user.role]);
    }
  }, [loading, user, router]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const result = await login(username, password);
      if (!result.ok) {
        const msg = result.error || "Could not sign in.";
        setError(msg);
        toast.error(msg);
        return;
      }
      toast.success("Signed in successfully");
      // Navigation is handled by the `user` effect once profile loads —
      // avoids a double router.replace race that slowed login.
    } catch {
      setError("Could not sign in.");
      toast.error("Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden bg-slate-950 p-10 text-slate-100 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(99,102,241,0.35),transparent_45%),radial-gradient(circle_at_85%_80%,rgba(16,185,129,0.18),transparent_45%)]"
        />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:44px_44px]"
        />

        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15 backdrop-blur">
              <Fingerprint className="size-6 text-indigo-300" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-[0.22em] text-white">
                COLLEGE
              </p>
              <p className="text-[10px] tracking-[0.3em] text-slate-400">
                ATTENDANCE
              </p>
            </div>
          </div>

          <div className="mt-20 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 backdrop-blur">
              <Sparkles className="size-3.5 text-indigo-300" />
              Built for modern campuses
            </div>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white xl:text-5xl">
              Every class.
              <br />
              Every college.
              <br />
              <span className="bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent">
                One attendance system.
              </span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-6 text-slate-400">
              Administrators, HODs, Teacher Guardians, CRs and students work from
              one live record — no registers, no repeated spreadsheets.
            </p>
          </div>

          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {highlights.map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur"
              >
                <Icon className="size-4 text-indigo-300" />
                <p className="mt-2 text-sm font-semibold text-white">{value}</p>
                <p className="text-[11px] text-slate-400">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
          {features.map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-400/80" />
              {item}
            </span>
          ))}
        </div>
      </section>

      {/* Form panel */}
      <section className="relative flex flex-col bg-background">
        <div className="flex items-center justify-between px-6 py-5 lg:px-10">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Fingerprint className="size-5" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-[0.16em]">COLLEGE</p>
              <p className="text-[9px] tracking-[0.24em] text-muted-foreground">
                ATTENDANCE
              </p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] text-muted-foreground sm:inline-flex">
              <ShieldCheck className="size-3" />
              Secure sign-in
            </span>
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-12 lg:px-10">
          <div className="w-full max-w-md">
            <div className="mb-8">
              <h2 className="text-2xl font-semibold tracking-tight">
                Sign in to your account
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Use your college username and password. Students sign in with
                their roll number.
              </p>
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username, roll number or email</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="admin / roll number / you@college.edu"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="h-11 pr-11 pl-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              {error ? (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <Button
                type="submit"
                size="lg"
                className="h-11 w-full"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 rounded-xl border bg-muted/30 p-3 text-[11px] leading-5 text-muted-foreground">
              <p className="font-medium text-foreground">First time here?</p>
              <p className="mt-0.5">
                Your college administrator creates your account. Students receive
                their roll number as the initial password and are asked to change
                it after the first sign-in.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
