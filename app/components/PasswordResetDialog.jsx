// app/components/PasswordResetDialog.jsx
// Small modal used by HOD / TG / admin pages to set a new password for an account.
"use client";
import { useState } from "react";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500";

export default function PasswordResetDialog({
  open,
  targetName,
  busy = false,
  onClose,
  onSubmit,
}) {
  if (!open) return null;
  // Mounting the body only while open gives every dialog a fresh form.
  return (
    <DialogBody
      targetName={targetName}
      busy={busy}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}

function DialogBody({ targetName, busy, onClose, onSubmit }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setError("");
    try {
      await onSubmit(password);
    } catch (err) {
      setError(err?.message || "Could not set the password.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Set a new password"
    >
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-2xl"
      >
        <h2 className="text-base font-bold text-slate-100">Set a new password</h2>
        <p className="text-xs text-slate-400 mt-1 mb-4 break-words">
          {targetName ? `For ${targetName}. ` : ""}Share the new password with
          them directly.
        </p>

        <div className="space-y-3">
          <input
            type="password"
            autoFocus
            placeholder="New password (min 6)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={6}
            required
            className={field}
          />
          <input
            type="password"
            placeholder="Repeat new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={6}
            required
            className={field}
          />
        </div>

        {error && (
          <p className="mt-3 text-xs font-semibold text-rose-400 break-words">
            {error}
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex-1 bg-slate-800 border border-slate-700 text-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex-1 bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Set password"}
          </button>
        </div>
      </form>
    </div>
  );
}
