# COLLEGE ATTENDANCE

Multi-college attendance management platform for administrators, HODs, Teacher
Guardians (TG), Class Representatives (CR) and students.

**Super Admin → College → Branch → HOD → Teacher Guardian (TG) → Class Representative (CR) → Student**

Every section keeps one shared attendance record. Multiple CRs assigned to one
section see and edit the same live record (saved through a transactional
upsert with edit history). TGs supervise assigned sections, HODs oversee a
branch, and the Super Admin operates colleges, branches and every account
across the platform.

Built with Next.js (App Router), Tailwind CSS, shadcn-style UI components, Recharts
and Supabase (PostgreSQL, Authentication, Realtime). Server routes use the
Supabase secret key for trusted account and attendance operations.

## How the platform fits together

| Layer | Who | What they do |
| --- | --- | --- |
| Super Admin | Platform owner | Creates colleges, branches and one HOD account per branch. Sees account/setup activity; attendance reporting stays with HOD, TG and CR. |
| College | Container | Holds one or more branches (departments). |
| Branch | Department | Owned by an HOD. Holds classes, sections and accounts. |
| HOD | Head of Department | Creates TGs, sections (with semester) and students. Manages TG accounts, resets passwords and reads branch reports. |
| TG | Teacher Guardian | Supervises assigned sections, creates CRs and reviews per-student attendance. |
| CR | Class Representative | Marks and edits the shared daily attendance sheet for their section (no separate approval step). |
| Student | Learner | Signs in with their roll number and sees their own attendance, calendar and reports. |
| Parent / Guardian | Read-only viewer | Linked to one student; views the same live records without edit access. |

### One shared record per section

- Attendance doc id: `sectionId_date`. One shared record per section per day.
- CRs can mark **today only**, between **08:00 and 15:00** (Asia/Kolkata).
  The UI shows a green “Time in” / red “Time out” status and the API enforces
  the same rule.
- Each student is `present`, `absent` or `late`. In reports, `present` and
  `late` both count as attended.
- Minimum attendance is **60%**, students are flagged at **75%**, and 85%+ is
  shown as excellent. All three are configurable.
- A CR edit writes `attendance_history` and a live activity entry in one
  database transaction, so co-CRs never overwrite each other silently.
- Marks stay as a local draft until the CR clicks **Save attendance**; changing
  date/period or leaving the page warns about unsaved changes.
- If a CR loses connection, marks are queued in the browser and synced on
  reconnect.

## Navigation map

Navigation is grouped by the question each role is answering: set up → manage
people → mark attendance → read reports.

### Super Admin
- **Command centre** → Overview, User activity, All accounts, Danger zone
- **Campus setup** → Colleges & branches, HOD accounts

Attendance analytics is intentionally **not** part of the Super Admin
workspace: attendance is owned by HOD, TG and CR. **User activity** lists
sign-ins, account creation, edits, deactivations, password resets and
campus-setup changes. The Super Admin overview shows recent *user* activity so
account work is never buried under daily marks. The feed can be downloaded as
CSV.

### HOD
- **Department** → Overview
- **People** → Teachers, Students
- **Academics** → Classes & sections
- **Attendance** → Reports & exports

### TG
- **Teaching** → Overview, My classes
- **People** → CR accounts, Students
- **Attendance** → Report and export

### CR
- **Daily work** → Mark attendance
- **Class** → Students, Edit history
- **Insights** → Class reports

### Student
- **My attendance** → Overview, Calendar
- **Records** → Subject records, Reports

### Parent / Guardian
- **My child** → Overview
- **Read-only records** → Attendance, Summary

## Attendance alerts and reports

- When a student drops below 75%, a weekly notification is written to the
  student, their CRs and their TGs. It is refreshed after every attendance save
  and by a nightly cron.
- HOD and TG overviews show a read-only low-attendance watchlist.
- A Monday cron stores weekly branch reports; HOD can download each as Excel.
- The Super Admin user-activity feed can be exported as CSV, and old entries are
  pruned by a nightly retention job (365 days by default).

## Daily workflow

1. **Super Admin** creates a college, adds its branches and creates one HOD per
   branch.
2. **HOD** creates Teacher Guardians, adds sections (name + semester; the class
   is created automatically on the HOD's branch) and adds students.
3. **HOD / TG** create CR accounts for each section.
4. **CR** marks attendance for the day. Co-CRs edit the same live record.
5. **Everyone** reads the same live data: students see their own record, TG and
   HOD see section/branch reports, parents see a read-only view, and the Super
   Admin manages setup and user activity.

## Features

- Six role-based dashboards: Super Admin, HOD, TG, CR, Student and Parent
- Multi-college and multi-branch hierarchy created from the admin console
- HOD creates TGs; HOD and TG can create CRs and add/edit students
- Section-first setup: section + semester auto-creates the matching class
- CRs mark and edit attendance without separate approval; shared section record
- Attendance writes go through `/api/attendance` inside a version-checked database transaction,
  producing edit history in `attendance_history` and activity entries
- Live attendance via Supabase Realtime (shared records update without refresh)
- All accounts table with role filters, search, sorting, email editing and account deletion
- Admin can change HOD usernames; HOD can change TG usernames — login follows the new username
- New staff accounts get auto-generated usernames like `0133T03001`
  (`college + role code + server-side 3-digit counter`), so no manual naming is needed.
  The create dialog locks the username and prefills the password with the same value
  (editable). The 3-digit counter (001–999) advances only when the account is
  actually created.
- Attendance activity is separated from account/setup activity for admins
- Sign-in events, account changes and campus-setup changes appear in the Super
  Admin user-activity feed, with CSV export
- Semester rollover archives and clears live attendance; reports can be filtered
  by semester, and HOD can delete completed-semester data (archive kept).
- Students and parents see only the current semester's attendance.
- CRs can mark offline; edits are queued and synced on reconnect
- Low-attendance alerts (flag at 75%, minimum 60%) delivered as in-app
  notifications to the student, CR and TG
- Weekly branch Excel reports generated automatically every Monday
- Bulk activate / deactivate / reset / delete for TG and CR accounts
- Read-only parent/guardian logins linked to one student
- Semester rollover for HOD classes, with the old attendance archived
- Students sign in with their roll number; admins/staff with their username or
  email. The initial password is the roll
  number (zero-padded to six characters) and can be changed after first login.
  Changing a roll number resets that generated password to the new roll (a
  student-chosen password is never overwritten).
- Reports and analytics: daily / weekly / monthly trends, per branch, college,
  section and student
- Per-student present %, present days, absent days and marked days
- Excel export for HOD branch reports and TG/HOD session detail pages
- Cascading account actions: deleting or deactivating a TG follows through to
  the CRs in that TG's sections
- Profile, settings and voluntary password change flows

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the Supabase URL and keys
npm run dev
```

## Environment variables

```
# Supabase project config
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
# Server-only secret key (never expose to the browser)
SUPABASE_SECRET_KEY=sb_secret_...

# Domain used for generated account emails (default: sahu.invalid)
LOGIN_EMAIL_DOMAIN=sirt.in

# Protects the daily and weekly cron endpoints
CRON_SECRET=change-me

# Used only by `npm run seed:admin`
SAHU_ADMIN_EMAIL=admin@sahu.invalid
SAHU_ADMIN_PASSWORD=Admin@2026
SAHU_ADMIN_NAME=Super Admin

# Optional attendance policy (defaults shown)
NEXT_PUBLIC_ATTENDANCE_MINIMUM=60
NEXT_PUBLIC_ATTENDANCE_ALERT=75
NEXT_PUBLIC_ATTENDANCE_EXCELLENT=85

# Optional nightly activity retention in days (default 365)
ACTIVITY_RETENTION_DAYS=365
```

Note: `SUPABASE_SECRET_KEY` is required for the account management and
attendance API routes (`/api/accounts`, `/api/attendance`, password resets, …)
and must stay server-side. Apply `supabase/schema.sql` in the Supabase SQL
Editor before running the app.

## First super admin

Create/reset the Super Admin account (Supabase Auth + `users` row):

```bash
npm run seed:supabase-admin
```

The default credentials are `admin@sirt.in` / `Admin@2026` (username `admin`)
and can be overridden with `SAHU_ADMIN_EMAIL`, `SAHU_ADMIN_PASSWORD` and
`SAHU_ADMIN_NAME`.

## Database schema and policies

- The SQL schema lives in `supabase/schema.sql` — run it once in the Supabase
  Dashboard → SQL Editor. It creates all tables, indexes and realtime tables.
- Client reads use the publishable key with row level security policies;
  server routes use the secret key, which bypasses RLS.

## Scripts

```bash
npm run dev       # start the Next.js dev server
npm run build     # production build
npm run lint      # eslint over app/, lib/ and components/
npm run seed:supabase-admin   # create/reset the Super Admin
```

## Vercel deployment

Add every variable from `.env.example` under **Project Settings → Environment
Variables** (Production, Preview and Development as needed).

- `SUPABASE_SECRET_KEY` is server-only. Never commit it to Git or expose it to
  the browser (never use a `NEXT_PUBLIC_` prefix for it).
- Set `CRON_SECRET` in Vercel too — Vercel Cron automatically sends it as
  `Authorization: Bearer <CRON_SECRET>` to the paths in `vercel.json`.
- `NEXT_PUBLIC_*` values are embedded in the browser bundle at build time, so
  redeploy after changing any of them.

## Deployment notes

- Account creation, password resets and attendance writes must stay server-side
  (Supabase secret-key client). Client writes to accounts are not trusted.
- Apply the RLS policies in `supabase/schema.sql` before using the workspace
  beyond local development.

## Roadmap / future improvements

Remaining ideas after this hardening pass:

- Email delivery for weekly reports (currently generated and downloadable).
- Self-service guardian invitations instead of HOD/TG-created logins.
- Configurable alert quiet hours and escalation to HOD after repeated alerts.
- Push notifications for mobile devices in addition to the in-app bell.
