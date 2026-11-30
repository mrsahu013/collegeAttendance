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

### One shared record per section

- Attendance document id: `sectionId_date`.
- Each student is `present`, `absent` or `late`. In reports, `present` and
  `late` both count as attended.
- A CR edit writes `attendance_history` and a live activity entry in one
  Firestore transaction, so co-CRs never overwrite each other silently.

## Navigation map

Navigation is grouped by the question each role is answering: set up → manage
people → mark attendance → read reports.

### Super Admin
- **Command centre** → Overview, User activity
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
- **Attendance** → Marked sessions

### CR
- **Daily work** → Mark attendance
- **Class** → Students, Edit history
- **Insights** → Class reports

### Student
- **My attendance** → Overview, Calendar
- **Records** → Subject records, Reports

## Daily workflow

1. **Super Admin** creates a college, adds its branches and creates one HOD per
   branch.
2. **HOD** creates Teacher Guardians, adds sections (name + semester; the class
   is created automatically on the HOD's branch) and adds students.
3. **HOD / TG** create CR accounts for each section.
4. **CR** marks attendance for the day. Co-CRs edit the same live record.
5. **Everyone** reads the same live data: students see their own record, TG and
   HOD see section/branch reports, and the Super Admin sees platform analytics.

## Features

- Five role-based dashboards: Super Admin, HOD, TG, CR and Student
- Multi-college and multi-branch hierarchy created from the admin console
- HOD creates TGs; HOD and TG can create CRs and add/edit students
- Section-first setup: section + semester auto-creates the matching class
- CRs mark and edit attendance without separate approval; shared section record
- Attendance writes go through `/api/attendance` inside a Firestore transaction,
  producing edit history in `attendance_history` and activity entries
- Live attendance via Firestore `onSnapshot` (real-time shared records)
- Attendance activity is separated from account/setup activity for admins
- Sign-in events, account changes and campus-setup changes appear in the Super
  Admin user-activity feed, with CSV export
- Low-attendance watchlist on HOD and TG overviews (below 75% with marked days)
- Students sign in with their roll number; the initial password is the roll
  number (zero-padded to six characters) and can be changed after first login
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
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_DATABASE_URL=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

NEXT_PUBLIC_MASTER_ADMIN_EMAIL=you@gmail.com

NEXT_PUBLIC_CONTACT_EMAIL=you@gmail.com

FIREBASE_SERVICE_ACCOUNT={...service account json...}

CRON_SECRET=change-me
```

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

## Deployment notes

- Account creation, password resets and attendance writes must stay server-side
  (Firebase Admin SDK). Client writes to accounts are not trusted.
- Firestore security rules isolate colleges / branches and scope HOD, TG, CR and
  student reads. Deploy before using the workspace beyond local development.

## Roadmap / future improvements

These are the next changes identified during the hardening pass:

- **Semester rollover:** bulk move a class from Sem N to Sem N+1 and archive the
  old attendance summary.
- **Timetable periods:** optional per-period attendance instead of one daily
  sheet per section.
- **Attendance alerts:** notify students, CRs and TG when the watchlist flags a
  student below a configurable threshold (the read-only watchlist already exists).
- **Parent / guardian view:** a read-only login that can only see one student.
- **Scheduled reports:** email a weekly HOD/branch Excel report automatically.
- **Activity retention:** auto-archive user-activity entries older than a
  configurable window (CSV export already exists).
- **Bulk account actions:** select multiple CRs/TGs and reset or update them at
  once.
- **Offline marking:** queue CR attendance edits while the network is down and
  sync when the connection returns.
