// app/account/page.jsx
"use client";
import { useState } from "react";
import {
  signOut,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { ROLE_LABEL, displayLogin } from "@/lib/roles";
import {
  useCRDashboard,
  useToast,
  authLoadingScreen,
} from "@/lib/useCRDashboard";
import AppShell from "../components/AppShell";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-cyan-500 text-slate-100";

function Row({ label, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-4 py-3 border-b border-slate-800/70 last:border-b-0">
      <dt className="text-xs font-semibold text-slate-400">{label}</dt>
      <dd className="text-sm text-slate-100 sm:text-right break-words">
        {children ?? "—"}
      </dd>
    </div>
  );
}

export default function AccountPage() {
  const { user, loadingAuth, staff } = useCRDashboard();
  const { toast, showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  if (loadingAuth) return authLoadingScreen;
  if (!user || !staff) return null;

  const changePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast("New password must be at least 6 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("The new passwords do not match.", "error");
      return;
    }
    setSaving(true);
    try {
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword,
      );
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password updated.");
    } catch (err) {
      const msg =
        err?.code === "auth/wrong-password" ||
        err?.code === "auth/invalid-credential"
          ? "Current password is incorrect."
          : err?.message || "Could not change the password.";
      showToast(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="My account"
      subtitle={ROLE_LABEL[staff.role] || "Staff account"}
      toast={toast}
    >
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <h2 className="text-base sm:text-lg font-semibold text-slate-200 mb-2">
          Account details
        </h2>
        <dl>
          <Row label="Name">{staff.name}</Row>
          <Row label="Role">{ROLE_LABEL[staff.role] || staff.role}</Row>
          <Row label="Username">
            {staff.username ? `@${staff.username}` : displayLogin(staff)}
          </Row>
          <Row label="College">{staff.collegeName || "—"}</Row>
          <Row label="Branch / department">
            {staff.branch || staff.deptKey}
          </Row>
          <Row label="Status">
            {staff.active === false ? "Disabled" : "Active"}
          </Row>
        </dl>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <h2 className="text-base sm:text-lg font-semibold text-slate-200 mb-1">
          Change password
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Enter your current password first. If you signed in with Google and
          never set a password, ask your HOD/admin to set one for you.
        </p>
        <form onSubmit={changePassword} className="space-y-3">
          <input
            type="password"
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            required
            className={field}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              placeholder="New password (min 6)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              required
              className={field}
            />
            <input
              type="password"
              placeholder="Repeat new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              required
              className={field}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-8 py-3 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {saving ? "Saving..." : "Update password"}
          </button>
        </form>
      </section>

      <button
        onClick={() => signOut(auth)}
        className="lg:hidden w-full bg-rose-500/10 border border-rose-500/30 text-rose-400 px-4 py-3 rounded-xl text-sm font-semibold hover:bg-rose-500 hover:text-white transition-colors"
      >
        Log out
      </button>
    </AppShell>
  );
}
