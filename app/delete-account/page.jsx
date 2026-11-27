// app/delete-account/page.jsx
'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { signOut } from 'firebase/auth';
import { ref, get, set, remove, serverTimestamp } from 'firebase/database';
import { auth, db } from '@/lib/firebase';
import { useCRDashboard, useToast, authLoadingScreen } from '@/lib/useCRDashboard';
import { DELETE_AFTER_DAYS, formatDeletionDate } from '@/lib/accountDeletion';
import AppShell from '../components/AppShell';

const CONFIRM_WORD = 'DELETE';

export default function DeleteAccountPage() {
  const { user, loadingAuth, role, crData } = useCRDashboard();
  const { toast, showToast } = useToast();

  const [pendingAt, setPendingAt] = useState(null); // requestedAt of an existing request
  const [checking, setChecking] = useState(true);
  const [agree, setAgree] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [scheduled, setScheduled] = useState(null); // requestedAt just created

  const adminEmail = (process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL || '').toLowerCase();
  const isAdmin = !!user?.email && !!adminEmail && user.email.toLowerCase() === adminEmail;

  // Is a deletion already waiting?
  useEffect(() => {
    if (!user) return;
    let alive = true;
    get(ref(db, `deletionRequests/${user.uid}`))
      .then((snap) => {
        if (alive) setPendingAt(snap.exists() ? Number(snap.val().requestedAt) || 0 : null);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  const schedule = async (e) => {
    e.preventDefault();
    if (!agree || typed.trim().toUpperCase() !== CONFIRM_WORD) return;

    setBusy(true);
    try {
      await set(ref(db, `deletionRequests/${user.uid}`), {
        requestedAt: serverTimestamp(),
        email: user.email || '',
      });
      const snap = await get(ref(db, `deletionRequests/${user.uid}`));
      const requestedAt = Number(snap.val()?.requestedAt) || Date.now();
      setScheduled(requestedAt);

      // Log out so that logging in again counts as changing your mind
      setTimeout(() => {
        signOut(auth);
      }, 8000);
    } catch (err) {
      console.error(err);
      showToast('Could not schedule the deletion: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await remove(ref(db, `deletionRequests/${user.uid}`));
      setPendingAt(null);
      showToast('Deletion cancelled. Your account stays.');
    } catch (err) {
      console.error(err);
      showToast('Could not cancel: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loadingAuth) return authLoadingScreen;
  if (!user) return null;
  if (role && role !== 'cr') return null;

  const canSubmit = agree && typed.trim().toUpperCase() === CONFIRM_WORD && !busy;

  return (
    <AppShell title="Delete account" subtitle="Remove your account and data for good" toast={toast}>
      <Link href="/profile" className="text-sm text-cyan-400 hover:underline">
        ← Back to profile
      </Link>

      {isAdmin ? (
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6">
          <p className="text-sm text-slate-300">The admin account cannot be deleted from here.</p>
        </section>
      ) : scheduled ? (
        /* ----- Just scheduled ----- */
        <section className="bg-emerald-500/10 border border-emerald-500/40 rounded-2xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-emerald-300">Deletion scheduled</h2>
          <p className="text-sm text-slate-200 mt-2">
            Your account and all its data will be deleted permanently on or after{' '}
            <strong>{formatDeletionDate(scheduled)}</strong>.
          </p>
          <p className="text-sm text-slate-300 mt-2">
            Changed your mind? <strong>Log in again before that date</strong> and the deletion is
            cancelled automatically.
          </p>
          <p className="text-xs text-slate-400 mt-3">You are being logged out in a few seconds.</p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="mt-4 bg-slate-800 border border-slate-700 text-slate-100 px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-700"
          >
            Log out now
          </button>
        </section>
      ) : checking ? (
        <p className="text-sm text-slate-400">Checking...</p>
      ) : pendingAt !== null ? (
        /* ----- Already waiting ----- */
        <section className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-amber-300">Deletion is already scheduled</h2>
          <p className="text-sm text-slate-200 mt-2">
            Your account will be deleted on or after <strong>{formatDeletionDate(pendingAt)}</strong>.
          </p>
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="mt-4 bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-6 py-3 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Cancelling...' : 'Keep my account'}
          </button>
        </section>
      ) : (
        /* ----- Ask ----- */
        <>
          <section className="bg-rose-500/10 border border-rose-500/40 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-rose-300">Warning: this cannot be undone</h2>
            <p className="text-sm text-slate-200 mt-2">
              If you do not log in for <strong>{DELETE_AFTER_DAYS} days</strong>, your account is
              deleted permanently from our server. These are removed:
            </p>
            <ul className="list-disc pl-5 mt-3 space-y-1 text-sm text-slate-300">
              <li>Your login{crData?.crName ? ` (${crData.crName})` : ''} and profile details</li>
              <li>Your 10-digit user ID</li>
              <li>Contact messages you sent with this email address</li>
            </ul>
            <p className="text-sm text-slate-300 mt-3">
              The class, its student roster and the attendance you recorded stay
              with your department; your login is detached from them.
            </p>
            <p className="text-sm text-slate-300 mt-3">
              Reports you already shared yourself (WhatsApp text, JPG) are outside the app and stay
              with the people you sent them to.
            </p>
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold text-slate-200">How it works</h2>
            <ol className="list-decimal pl-5 mt-3 space-y-1.5 text-sm text-slate-300">
              <li>You confirm below and you are logged out.</li>
              <li>
                You have {DELETE_AFTER_DAYS} days. <strong>Logging in again cancels the deletion</strong>.
              </li>
              <li>
                If you do not log in, your login and profile are deleted
                automatically. The clean-up runs once a day, so it can take up
                to a day after the {DELETE_AFTER_DAYS} days.
              </li>
            </ol>

            <form onSubmit={schedule} className="mt-5 space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-rose-500 shrink-0"
                />
                <span className="text-sm text-slate-200">
                  I understand that my account and all my data will be deleted permanently.
                </span>
              </label>

              <div>
                <label htmlFor="confirm-word" className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Type {CONFIRM_WORD} to confirm
                </label>
                <input
                  id="confirm-word"
                  type="text"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  placeholder={CONFIRM_WORD}
                  className="w-full sm:max-w-xs bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-3 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-3">
                <Link
                  href="/profile"
                  className="text-center bg-slate-800 border border-slate-700 text-slate-200 px-6 py-3 rounded-xl text-sm font-semibold hover:bg-slate-700"
                >
                  Keep my account
                </Link>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="bg-rose-600 text-white px-6 py-3 rounded-xl text-sm font-semibold hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {busy ? 'Scheduling...' : 'Delete my account'}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </AppShell>
  );
}