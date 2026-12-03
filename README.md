# COLLEGE ATTENDANCE

Multi-college attendance management platform for administrators, HODs, Teacher
Guardians (TG), Class Representatives (CR) and students.

**Super Admin → College → Branch → HOD → Teacher Guardian (TG) → Class Representative (CR) → Student**

Every section keeps one shared attendance record. Multiple CRs assigned to one
section see and edit the same live record (saved through a Firestore
transaction with edit history). TGs supervise assigned sections, HODs oversee a
branch, and the Super Admin operates colleges, branches and every account
across the platform.

Built with Next.js (App Router), Tailwind CSS, shadcn-style UI components, Recharts
and Firebase (Authentication + Cloud Firestore), plus the Firebase Admin SDK for
server-side account management.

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
  Firestore transaction, so co-CRs never overwrite each other silently.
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
- Attendance writes go through `/api/attendance` inside a Firestore transaction,
  producing edit history in `attendance_history` and activity entries
- Live attendance via Firestore `onSnapshot` (real-time shared records)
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
cp .env.example .env.local   # then fill in the Firebase web config and service account
npm run dev
```

## Environment variables

```
# Firebase web app config
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

# Server-only Admin SDK credentials
FIREBASE_SERVICE_ACCOUNT={...service account json...}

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

Note: `NEXT_PUBLIC_MASTER_ADMIN_EMAIL`, `NEXT_PUBLIC_CONTACT_EMAIL` and
`NEXT_PUBLIC_FIREBASE_DATABASE_URL` are **not read by the app** and can be
omitted (Firestore, not Realtime Database, is used). `NEW_ADMIN_EMAIL` is only
set temporarily when running `npm run admin:email`.

`FIREBASE_SERVICE_ACCOUNT` is required for the account management API routes
(`/api/accounts`, `/api/attendance`, password resets, …).

## First super admin

Create the initial Super Admin account (Firebase Auth + Firestore profile):

```bash
npm run seed:admin
```

The default credentials are `admin@sahu.invalid` / `Admin@2026` and can be
overridden with `SAHU_ADMIN_EMAIL`, `SAHU_ADMIN_PASSWORD` and
`SAHU_ADMIN_NAME`.

### Change the Super Admin email

Login resolves `username → usernames/admin → email → Firebase Auth`, so the
email must be updated in all three places. Run:

```bash
NEW_ADMIN_EMAIL=admin@sirt.in npm run admin:email
```

The username stays `admin` — only the email changes. Then update
`SAHU_ADMIN_EMAIL` in `.env.local` so any future `npm run seed:admin` uses the
new address. The script refuses to overwrite an email already used by another
account.

## Database rules and indexes

- Firestore rules live in `firestore.rules` (deployed with
  `firebase deploy --only firestore:rules`).
- Composite indexes live in `firestore.indexes.json` (deployed with
  `firebase deploy --only firestore:indexes`).

```bash
firebase login
firebase deploy --only firestore:rules,firestore:indexes
```

## Scripts

```bash
npm run dev       # start the Next.js dev server
npm run build     # production build
npm run lint      # eslint over app/, lib/ and components/
npm run seed:admin
```

## Vercel deployment

Add every variable from `.env.example` under **Project Settings → Environment
Variables** (Production, Preview and Development as needed).

- `FIREBASE_SERVICE_ACCOUNT` must be the full service-account JSON on a **single
  line**. Never commit it to Git.
- Set `CRON_SECRET` in Vercel too — Vercel Cron automatically sends it as
  `Authorization: Bearer <CRON_SECRET>` to the paths in `vercel.json`.
- `NEXT_PUBLIC_*` values are embedded in the browser bundle at build time, so
  redeploy after changing any of them.
- The `attendance_archive` rules are admin-only; no browser code reads them.

## Deployment notes

- Account creation, password resets and attendance writes must stay server-side
  (Firebase Admin SDK). Client writes to accounts are not trusted.
- Firestore security rules isolate colleges / branches and scope HOD, TG, CR and
  student reads. Deploy before using the workspace beyond local development.

## Roadmap / future improvements

Remaining ideas after this hardening pass:

- Email delivery for weekly reports (currently generated and downloadable).
- Self-service guardian invitations instead of HOD/TG-created logins.
- Configurable alert quiet hours and escalation to HOD after repeated alerts.
- Push notifications for mobile devices in addition to the in-app bell.
