// app/login/page.js
"use client";
import { useState } from "react";
import { auth, db } from "@/lib/firebase";
import {
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { ref, get } from "firebase/database";
import { useRouter } from "next/navigation";
import { resolveLoginEmail } from "@/lib/roles";

const friendlyError = (err) => {
  switch (err?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect username/email or password.";
    case "auth/user-disabled":
      return "This account has been disabled. Ask your HOD, TG or the administrator.";
    case "auth/invalid-email":
      return "That username or email address is not valid.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes or ask your HOD/TG to reset your password.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "";
    default:
      return err?.message || "Something went wrong. Please try again.";
  }
};

const isAdminEmail = (email) =>
  !!email &&
  !!process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL &&
  email.toLowerCase() ===
    process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL.toLowerCase();

export default function Login() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const routeAfterLogin = async (user) => {
    try {
      const staffSnap = await get(ref(db, `staff/${user.uid}`));
      if (staffSnap.exists()) {
        const role = staffSnap.val().role;
        router.replace(role === "hod" ? "/branch" : "/team");
        return;
      }
      if (isAdminEmail(user.email)) {
        router.replace("/admin");
        return;
      }
      const profile = await get(ref(db, `users/${user.uid}`));
      if (profile.exists() && profile.val().tgName) {
        router.replace("/");
        return;
      }
      router.replace("/register");
    } catch (err) {
      console.error(err);
      router.replace("/");
    }
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        resolveLoginEmail(identifier),
        password,
      );
      await routeAfterLogin(credential.user);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError("");
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      await routeAfterLogin(result.user);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl">
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500 mb-2 text-center">
          Mark Student Login
        </h1>
        <p className="text-center text-xs text-slate-400 mb-6">
          Admin, HOD, TG and CR accounts
        </p>

        {error && (
          <p className="text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl mb-4 text-sm">
            {error}
          </p>
        )}

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <input
            type="text"
            placeholder="Username or email"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
            autoComplete="username"
            autoCapitalize="none"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm focus:outline-none focus:border-cyan-500 text-slate-200 placeholder:text-slate-500"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm focus:outline-none focus:border-cyan-500 text-slate-200 placeholder:text-slate-500"
          />
          <div className="flex justify-end mb-2">
            <a
              href="/forgot-password"
              className="text-xs text-cyan-400 hover:underline"
            >
              Forgot password?
            </a>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 text-white p-3.5 rounded-xl font-semibold hover:opacity-90 disabled:opacity-50 transition-all shadow-lg shadow-cyan-900/20"
          >
            {loading ? "Please wait..." : "Login"}
          </button>
        </form>

        <p className="text-xs text-slate-500 mt-3 leading-relaxed">
          Username accounts are created by your HOD, TG or the admin. If you
          forgot the password, ask the person who created your account to reset
          it.
        </p>

        <div className="relative flex py-5 items-center">
          <div className="flex-grow border-t border-slate-800"></div>
          <span className="flex-shrink mx-4 text-slate-500 text-xs uppercase">
            Or
          </span>
          <div className="flex-grow border-t border-slate-800"></div>
        </div>

        <button
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full bg-slate-800 border border-slate-700 text-slate-200 p-3.5 rounded-xl font-semibold hover:bg-slate-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
        >
          <span>Sign in with Google</span>
        </button>
        <p className="text-center text-xs text-slate-500 mt-3">
          Google sign-in is only for accounts that were created with it before.
          New accounts use a username.
        </p>
      </div>
    </div>
  );
}
