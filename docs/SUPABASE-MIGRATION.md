# Supabase Migration & Firebase Rollback Guide

> **Current backend:** Supabase (PostgreSQL + Auth + Realtime).
> **Previous backend:** Firebase (Firebase Auth + Cloud Firestore + Admin SDK).
> This file exists so the project can be restored to Firebase if Supabase does not work out.

---

## 1. What changed (Firebase -> Supabase)

| Concern | Firebase (old) | Supabase (new) |
|---|---|---|
| Browser client | `lib/firebase/client.ts` | `lib/supabase/client.ts` |
| Server/Admin client | `lib/firebase/admin.ts` | `lib/supabase/server.ts` |
| Realtime | `lib/firebase/hooks.ts` (`onSnapshot`) | `lib/supabase/hooks.ts` (`postgres_changes`) |
| Row mapping | `lib/firebase/converters.ts`, `lib/hooks/mappers.ts` | `lib/supabase/mappers.ts` |
| Database | Firestore collections | Postgres tables in `supabase/schema.sql` |
| Auth | Firebase Auth | Supabase Auth |

## 2. Rollback to Firebase (step by step)

1. **Restore env vars:** copy the old Firebase values from `git show <commit-before-migration>:my-app/.env.local.example`
   into `.env.local` (`NEXT_PUBLIC_FIREBASE_*`, `FIREBASE_SERVICE_ACCOUNT`, `LOGIN_EMAIL_DOMAIN`).
2. **Restore imports** in these files to their Firebase versions (all kept commented in the source):
   - `lib/auth-context.tsx` -> `lib/firebase/client.ts`
   - `lib/api-client.ts` -> Firebase ID token from `auth.currentUser`
   - `lib/hooks/*` -> `@/lib/firebase/hooks` + `@/lib/firebase/converters`
   - `app/api/*` -> `@/lib/firebase/admin`
3. **Restore the archived Firestore data** (export taken before the cut-over):
   - `scripts/firebase-export/` (if present) or the Firestore console export.
   - Restore collections: `users, usernames, usernameCounters, colleges, branches, classes,
     sections, students, attendance, attendance_history, attendance_archive,
     notifications, weekly_reports, periods, tg_assignments, cr_assignments, activity_logs`.
4. **Re-seed the admin account** with `node scripts/seed-admin.mjs`
   (default: `admin@sirt.in` / `Admin@2026`, username `admin`).
5. **Deploy:** `git commit` + `git push`, then verify `GET /api/health` reports the new commit.

## 3. Supabase setup (fresh install)

1. Create a free project at https://supabase.com.
2. Run the entire `supabase/schema.sql` in Dashboard > SQL Editor.
3. Put these in `.env.local` (never commit them):

```
NEXT_PUBLIC_SUPABASE_URL=https://hfemfxdzthxohfejriem.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...        # server only
```

4. `npm install @supabase/supabase-js @supabase/ssr`
5. `npm run build` then push to deploy.

## 4. Field mapping (Firestore doc -> Postgres row)

Firestore camelCase keys map to Postgres snake_case:
`sectionId -> section_id`, `classId -> class_id`, `branchId -> branch_id`,
`rollNumber -> roll_number`, `batch -> batch`, `tgUids -> tg_uids`, etc.
`records` and `summary` become `jsonb` columns.

## 5. Notes

- The Supabase **publishable** key is safe in the browser. The **secret** key is used only
  server-side (`lib/supabase/server.ts`) and must never be prefixed with `NEXT_PUBLIC_`.
- Free projects pause after ~7 days of inactivity. Keep a little traffic or upgrade to Pro.
- No automatic backups on Free — export the database regularly from the dashboard.
