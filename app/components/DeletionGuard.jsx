// app/components/DeletionGuard.jsx
// Mounted once in the layout.
//  - Logging in again after asking for deletion cancels the deletion.
//  - If someone is still signed in somewhere while a deletion is waiting, a banner offers to cancel it.
'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { ref, get, remove } from 'firebase/database';
import { auth, db } from '@/lib/firebase';
import { formatDeletionDate } from '@/lib/accountDeletion';

export default function DeletionGuard() {
  const pathname = usePathname() || '';
  const [pending, setPending] = useState(null); // { uid, requestedAt }
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        if (alive) setPending(null);
        return;
      }

      try {
        const snap = await get(ref(db, `deletionRequests/${user.uid}`));
        if (!alive) return;
        if (!snap.exists()) {
          setPending(null);
          return;
        }

        const requestedAt = Number(snap.val().requestedAt) || 0;
        const lastLogin = Date.parse(user.metadata?.lastSignInTime || '') || 0;

        if (lastLogin > requestedAt) {
          // A fresh login after the request: the person came back
          await remove(ref(db, `deletionRequests/${user.uid}`));
          if (!alive) return;
          setPending(null);
          setNotice('Welcome back! Your account deletion was cancelled.');
        } else {
          setPending({ uid: user.uid, requestedAt });
        }
      } catch (err) {
        console.error('Deletion check failed', err);
      }
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const cancel = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await remove(ref(db, `deletionRequests/${pending.uid}`));
      setPending(null);
      setNotice('Account deletion cancelled.');
    } catch (err) {
      console.error(err);
      setNotice('Could not cancel. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {notice && (
        <div
          role="status"
          aria-live="polite"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
          className="fixed left-1/2 -translate-x-1/2 z-[70] max-w-md w-[92%] px-4 py-3 rounded-xl text-sm font-semibold shadow-2xl border bg-emerald-950 text-emerald-200 border-emerald-500/50"
        >
          {notice}
        </div>
      )}

      {pending && pathname !== '/delete-account' && (
        <div
          role="alert"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
          className="print:hidden fixed inset-x-4 sm:left-auto sm:right-4 sm:max-w-sm z-[65] rounded-2xl border border-amber-500/50 bg-amber-950/95 backdrop-blur p-4 shadow-2xl"
        >
          <p className="text-sm font-bold text-amber-300">Your account will be deleted</p>
          <p className="text-xs text-amber-100 mt-1">
            All your data is removed on or after {formatDeletionDate(pending.requestedAt)}.
          </p>
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="mt-3 w-full bg-amber-500 text-slate-950 py-2.5 rounded-xl text-sm font-semibold hover:bg-amber-400 disabled:opacity-50"
          >
            {busy ? 'Cancelling...' : 'Keep my account'}
          </button>
        </div>
      )}
    </>
  );
}