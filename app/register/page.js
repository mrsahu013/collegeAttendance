// app/register/page.js
// Public registration is closed. Accounts are created by the hierarchy:
// admin -> HOD -> TG -> CR.
"use client";
import Link from "next/link";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useCRDashboard } from "@/lib/useCRDashboard";

export default function RegisterClosed() {
  const { user } = useCRDashboard();

  return (
    <div className="flex-1 bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans">
      <div className="max-w-lg w-full bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl">
        <h1 className="text-2xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500 mb-3 text-center">
          Registration is closed
        </h1>

        <p className="text-sm text-slate-300 text-center leading-relaxed">
          CR accounts are created by your Teacher Guardian (TG). TGs are created
          by their HOD, and HODs are created by the administrator.
        </p>

        <div className="mt-5 bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-400 leading-relaxed">
          <p className="font-semibold text-slate-200 mb-1">
            How to get an account
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Ask your TG to create a CR account for your class.</li>
            <li>Your TG will give you the username and password.</li>
            <li>Log in here and complete your class details.</li>
          </ol>
        </div>

        {user ? (
          <>
            <p className="text-xs text-slate-500 mt-4 break-all">
              Signed in as {user.email || user.uid}
            </p>
            <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
              <button
                onClick={() => signOut(auth)}
                className="flex-1 bg-slate-800 border border-slate-700 text-slate-200 px-5 py-3 rounded-xl text-sm font-semibold hover:bg-slate-700"
              >
                Log out
              </button>
              <Link
                href="/login"
                className="flex-1 text-center bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-5 py-3 rounded-xl text-sm font-semibold hover:opacity-90"
              >
                Go to login
              </Link>
            </div>
          </>
        ) : (
          <Link
            href="/login"
            className="mt-5 block text-center bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-5 py-3 rounded-xl text-sm font-semibold hover:opacity-90"
          >
            Go to login
          </Link>
        )}

        <p className="text-center text-xs text-slate-500 mt-5">
          Need help? Use the{" "}
          <Link href="/contact" className="text-cyan-400 hover:underline">
            contact page
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
