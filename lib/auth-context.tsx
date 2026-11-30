"use client";

import * as React from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "@/lib/firebase/client";
import { toSessionUser } from "@/lib/firebase/converters";
import type { Role, SessionUser } from "@/lib/types";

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

const AuthContext = React.createContext<AuthContextValue | null>(null);

async function loadProfile(uid: string): Promise<SessionUser | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return toSessionUser(uid, snap.data());
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await loadProfile(firebaseUser.uid);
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
    const handle = username.trim().toLowerCase();
    if (!handle || !password) {
      return { ok: false, error: "Enter your username and password." };
    }

    let email = "";
    try {
      const response = await fetch("/api/auth/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: handle }),
      });
      if (!response.ok) {
        return { ok: false, error: "Invalid username or password." };
      }
      const resolved = (await response.json()) as { email?: string };
      email = resolved.email ?? "";
    } catch {
      return { ok: false, error: "Could not reach the sign-in service." };
    }

    if (!email) {
      return { ok: false, error: "Invalid username or password." };
    }

    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      // Retry with lowercased password: student initial passwords are lowercase
      // roll numbers, and Firebase passwords are case-sensitive. This lets a
      // student type the roll in any case while still allowing custom passwords
      // (first attempt above runs first).
      try {
        await signInWithEmailAndPassword(auth, email, password.toLowerCase());
      } catch {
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

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
