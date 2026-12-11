"use client";

/**
 * Global auth/session provider — SUPABASE VERSION.
 *
 * FIREBASE ROLLBACK NOTE:
 *   Old version used Firebase onAuthStateChanged + users/{uid} Firestore doc.
 *   Restore from git and switch imports to @/lib/firebase/client to roll back.
 *   Public API is unchanged: user, loading, login(), logout(), refreshProfile().
 */
import * as React from "react";

import { supabase } from "@/lib/supabase/client";
import { mapUser } from "@/lib/supabase/mappers";
import type { Role, SessionUser } from "@/lib/types";

// Where each role lands after login and after forced password change.
export const roleHome: Record<Role, string> = {
  admin: "/admin",
  hod: "/hod",
  tg: "/tg",
  cr: "/cr",
  student: "/student",
  parent: "/parent",
};

export const roleLabel: Record<Role, string> = {
  admin: "Super Admin",
  hod: "HOD",
  tg: "Teacher Guardian",
  cr: "Class Representative",
  student: "Student",
  parent: "Parent",
};

interface LoginResult { ok: boolean; error?: string }
interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

/** Fetch the app profile row for an auth user id. */
async function loadProfile(uid: string): Promise<SessionUser | null> {
  const { data, error } = await supabase.from("users").select("*").eq("uid", uid).maybeSingle();
  if (error || !data) return null;
  return mapUser(data as Record<string, unknown>);
}

/** Resolve a username / roll / email to a login email via the usernames table. */
async function resolveEmail(handle: string): Promise<string> {
  if (handle.includes("@")) return handle;
  const { data } = await supabase
    .from("usernames")
    .select("email")
    .eq("username", handle.toLowerCase())
    .maybeSingle();
  if (data?.email) return String(data.email);
  // Fast path matches the old Firebase domain convention.
  const domain = process.env.NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN ?? "sirt.in";
  return `${handle.toLowerCase()}@${domain}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    // Initial session + subscribe to auth changes (Supabase equivalent of onAuthStateChanged).
    let cancelled = false;
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      const sessionUser = data.session?.user ?? null;
      if (!sessionUser) {
        if (!cancelled) { setUser(null); setLoading(false); }
        return;
      }
      const profile = await loadProfile(sessionUser.id);
      if (!profile || profile.status === "inactive") {
        await supabase.auth.signOut();
        if (!cancelled) { setUser(null); setLoading(false); }
        return;
      }
      if (!cancelled) { setUser(profile); setLoading(false); }
    };
    void init();

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (cancelled) return;
      if (!session?.user) { setUser(null); setLoading(false); return; }
      const profile = await loadProfile(session.user.id);
      if (!profile || profile.status === "inactive") {
        await supabase.auth.signOut();
        setUser(null);
      } else setUser(profile);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const login = React.useCallback(async (username: string, password: string): Promise<LoginResult> => {
    const handle = username.trim().toLowerCase();
    if (!handle || !password) return { ok: false, error: "Enter your username and password." };
    try {
      const email = await resolveEmail(handle);
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        // Retry with lowercased password (legacy roll-number passwords).
        const retry = await supabase.auth.signInWithPassword({ email, password: password.toLowerCase() });
        if (retry.error) return { ok: false, error: retry.error.message };
      }
      const uid = data?.user?.id ?? (await supabase.auth.getUser()).data.user?.id;
      if (!uid) return { ok: false, error: "Invalid username or password." };
      const profile = await loadProfile(uid);
      if (!profile || profile.status === "inactive") {
        await supabase.auth.signOut();
        return { ok: false, error: "Invalid username or password." };
      }
      setUser(profile);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not sign in." };
    }
  }, []);

  const logout = React.useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  const refreshProfile = React.useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) { setUser(null); return; }
    setUser(await loadProfile(data.user.id));
  }, []);

  const value = React.useMemo(
    () => ({ user, loading, login, logout, refreshProfile }),
    [user, loading, login, logout, refreshProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
