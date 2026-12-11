"use client";



/**
 * Developer note: Shared project module.
 * File: lib/auth-context.tsx
 */
/**
 * Global auth/session provider.
 * - Listens to Firebase Auth (onAuthStateChanged).
 * - Loads the matching users/{uid} profile and maps it to SessionUser.
 * - Exposes user, loading, refreshProfile(), logout().
 * Consumed by: every page, apiFetch(), DashboardLayout.
 */
import * as React from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "@/lib/firebase/client";
import { toSessionUser } from "@/lib/firebase/converters";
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

interface LoginResult {
  ok: boolean;
  error?: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

// React context consumed by useAuth() across the app.
const AuthContext = React.createContext<AuthContextValue | null>(null);

/** Fetch users/{uid} and map it to SessionUser; null if the doc is missing. */
async function loadProfile(uid: string): Promise<SessionUser | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return toSessionUser(uid, snap.data());
}

// Helper function `AuthProvider`.
export function AuthProvider({ children }: { children: React.ReactNode }) {
  // `loading` guards redirects until we know whether a session exists.
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      // No Firebase session -> clear app user, stop loading.
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await loadProfile(firebaseUser.uid);
        // Inactive or missing profile -> sign out immediately (defense in depth).
        if (!profile || profile.status === "inactive") {
          await signOut(auth);
          setUser(null);
          setLoading(false);
          return;
        }
        setUser(profile);
      } catch (error) {
        console.error("Could not load the signed-in profile.", error);
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const login = React.useCallback(async (username: string, password: string): Promise<LoginResult> => {
    // Normalize input once; usernames are stored lowercase.
    const handle = username.trim().toLowerCase();
    if (!handle || !password) {
      return { ok: false, error: "Enter your username and password." };
    }

    const loginDomain = process.env.NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN ?? "";
    // Server fallback: username/roll -> email (admin / changed-email accounts).
    const resolveEmail = async () => {
      const response = await fetch("/api/auth/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: handle }),
      });
      if (!response.ok) return "";
      const resolved = (await response.json()) as { email?: string };
      return resolved.email ?? "";
    };

    let email = "";
    // Already an email? use it as-is.
    if (handle.includes("@")) {
      email = handle;
    } else if (loginDomain && handle !== "admin") {
      // Accounts use <normalized username>@<login domain>. Building it here
      // removes one network round trip from every normal login.
      email = `${handle}@${loginDomain.replace(/^@/, "")}`;
    } else {
      // Admin email can be changed independently, and older deployments may not
      // expose the domain, so keep the server-side mapping lookup for these.
      try {
        email = await resolveEmail();
      } catch {
        return { ok: false, error: "Could not reach the sign-in service." };
      }
      if (!email) {
        return { ok: false, error: "Invalid username or password." };
      }
    }

    const trySignIn = async (candidate: string) => {
      for (const attempt of [password, password.toLowerCase()]) {
        try {
          await signInWithEmailAndPassword(auth, candidate, attempt);
          return true;
        } catch {
          // Firebase passwords are case-sensitive; student initial passwords are
          // lowercase roll numbers, so the second attempt handles uppercase input.
        }
      }
      return false;
    };

    if (await trySignIn(email)) {
      // Fast path — the common case needs no extra network call.
    } else {
      // A non-admin account may have had its email changed by an admin. Only in
      // that failure case do we pay for the server-side username lookup.
      let mapped = "";
      if (loginDomain && !handle.includes("@") && handle !== "admin") {
        try {
          mapped = await resolveEmail();
        } catch {
          mapped = "";
        }
      }
      const recovered = mapped ? await trySignIn(mapped) : false;
      if (!recovered && !(await trySignIn(email))) {
        return { ok: false, error: "Invalid username or password." };
      }
    }

    // Profile is loaded by onAuthStateChanged; navigation is handled by the caller
    // watching `user`. Record the sign-in in the admin user-activity feed without
    // blocking navigation if the log write fails.
    const signedIn = auth.currentUser;
    if (signedIn) {
      void signedIn
        .getIdToken()
        .then((token) =>
          fetch("/api/auth/login", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
          }),
        )
        .catch(() => undefined);
    }

    return { ok: true };
  }, []);

  const logout = React.useCallback(async () => {
    await signOut(auth);
    setUser(null);
  }, []);

  const refreshProfile = React.useCallback(async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;
    const profile = await loadProfile(firebaseUser.uid);
    setUser(profile);
  }, []);

  const value = React.useMemo(
    () => ({ user, loading, login, logout, refreshProfile }),
    [user, loading, login, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// React hook `useAuth` (state/lifecycle logic).
export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
