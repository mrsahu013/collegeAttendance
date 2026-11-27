# Mark Student

Attendance app for colleges with a four-level account hierarchy:

**Administrator → HOD → Teacher Guardian (TG) → Class Representative (CR)**

Each section keeps one student roster, used for attendance in Semester 1 to 8,
and the CR can share the result on WhatsApp or as a JPG. HODs manage students
section-wise; TGs manage their own class roster; CRs can view the roster and mark
attendance.

Built with Next.js (App Router), Tailwind CSS and Firebase (Authentication and
Realtime Database), plus the Firebase Admin SDK for account management.

## Features

- Username + password accounts (no email needed for HOD / TG / CR)
- Administrator creates HODs for a college + branch (department)
- HOD sees every class in their department, creates classes and TGs
- HOD creates a class (branch + section) before a CR exists, adds its students
  and assigns one TG
- TG sees only their assigned classes and creates the CR for each class
- CR keeps the original attendance, progress and profile pages; the student list is read-only
- HOD / TG class workspace: report, attendance editor, student roster
- Section-wise student management for HODs, with bulk paste (`Name, Roll`)
- Server-side account creation, password reset, disable/enable and deletion
- Scope enforced by Realtime Database rules, not just the UI
- One shared student roster, bulk paste (`Name, Roll`) or CSV/roll-range import
- Semester-wise attendance (Sem 1 to 8), kept for 180 days
- Progress page with per-semester and per-student percentages (below 75% in red)
- Share as WhatsApp text or download as a JPG
- Admin panel: hierarchy, CR management, attendance logs, broadcasts, messages
- Contact page (no login needed) with a reply code such as `MS-K7P2X9QF4M`

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev
```

## Environment variables

Put these in `.env.local` and in your hosting provider's environment settings.

```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_DATABASE_URL=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

# The one administrator account (used by /admin and the database rules)
NEXT_PUBLIC_MASTER_ADMIN_EMAIL=you@gmail.com

# Optional: address shown on the Contact page. Falls back to the admin email.
NEXT_PUBLIC_CONTACT_EMAIL=you@gmail.com

# Server-only: lets /api/accounts create and delete Firebase Auth users.
# Paste the service-account JSON as a single-line value.
FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}

# Protects the daily deletion cron endpoint
CRON_SECRET=change-me
```

`FIREBASE_SERVICE_ACCOUNT` is required for account management. Without it the
HOD / TG / admin "create account" and "reset password" actions fail.

## Database rules

Option A — Firebase Console:

1. Open Firebase Console → Realtime Database → Rules.
2. Paste the contents of `database.rules.json`.
3. Replace the administrator email (`mrsahu013@gmail.com` in the file) with your
   own, in lowercase. It must match `NEXT_PUBLIC_MASTER_ADMIN_EMAIL`.
4. Publish.

Option B — Firebase CLI (from the project folder):

```bash
firebase use --add            # pick your Firebase project once
firebase deploy --only database
```

`firebase.json` already points the CLI at `database.rules.json`. Run the
deployment again whenever the rules change.

The rules are the real authorization layer: HOD read/write is limited to their
`deptKey`, TG access is limited to classes whose `tgUid` matches them, and
`usernames` is server-only. Deploy the rules before creating hierarchy accounts.

## Data model

| Path | Content |
| --- | --- |
| `classes/{classId}` | class record: name, section, semester, college, branch, `deptKey`, `tgUid`, `crUid`, created by |
| `users/{uid}` | CR login profile (name, roll, `classId`, `deptKey`, `classKey`, username, userId) |
| `students/{classId}/{sid}` | `name`, `rollNumber` |
| `attendance/{classId}/sem{1-8}/{YYYY-MM-DD}` | `date`, `semester`, `timestamp`, `present[]`, `absent[]` |
| `staff/{uid}` | HOD / TG account (role, name, username, `deptKey`, college, branch, active) |
| `deptStaff/{deptKey}/{uid}` | staff-index used to list a department |
| `deptClasses/{deptKey}/{classId}` | class-index used by the HOD |
| `tgClasses/{tgUid}/{classId}` | class-index used by the TG |
| `usernames/{username}` | server-only map from username to uid and role |
| `userIds/{10-digit}` | uid that owns the ID |
| `announcements/global` | `message`, `timestamp` |
| `messages/{ticket}` | `name`, `email`, `type`, `message`, `createdAt`, `status`, `reply` |

A class exists before its CR account, so `classes/{classId}` is the source of
truth for the roster and attendance. Legacy classes created before this model
use `classId === crUid`; their `students/{uid}` and `attendance/{uid}` data is
left in place and appears through the same paths. The admin **Hierarchy →
Rebuild departments** action creates missing class records and re-indexes them.

`deptKey` is `<college-slug>~<branch-slug>`, for example
`abc-college~computer-science`. Class and CR accounts carry it permanently so
the department cannot drift when a display name changes.

## Routes

| Route | Access |
| --- | --- |
| `/` , `/students`, `/progress`, `/profile` | CR |
| `/branch` | HOD (all classes in their department) |
| `/team` | TG (only their assigned classes) |
| `/class/[classId]` | HOD / TG who manage that class |
| `/account` | HOD / TG (profile and own password) |
| `/admin` | Administrator email only |
| `/login`, `/register`, `/forgot-password`, `/privacy`, `/contact` | Public (`/register` is a closed-signup notice) |

Public routes are listed in `PUBLIC_PATHS` in `lib/useCRDashboard.js`.

## Account lifecycle

- The administrator creates HODs. A HOD needs a college name and branch.
- A HOD creates classes (branch + section) and can assign one TG per class. A TG
  may own many classes.
- A HOD adds students section-wise from **Branch → Students**, then assigns the
  TG for that section. The TG creates the CR account for an assigned class.
  Only a TG can create a CR; one class has at most one CR.
- A HOD manages students section-wise from **Branch → Students**. A TG can add,
  edit, delete or bulk-import students in the classes assigned to them. A CR can
  view the roster but cannot change it.
- HODs and TGs can open a class, edit its attendance and roster, or set a new
  password for the CR. Deleting the CR login keeps the class, roster and
  attendance; deleting the class removes all three.
- Usernames, class ids and department keys are immutable from the client. The API
  is the only place that changes them.

## Updating the policy date

Change `LAST_UPDATED` in `lib/config.js`. The privacy page and the footer both read it.

## Notes

- Google sign-in is not available. Every account signs in with its username (or
  the administrator email) and a password. If an older Google-only account still
  exists, set a password for it in Firebase Console → Authentication before it
  can log in.
- Contact messages can be sent by anyone. If you get spam, enable Firebase App Check.
- Anyone who has a message code can read that message and its reply, so codes are long and random.
- Attendance older than 180 days is removed when a class is opened in the dashboard.
- The daily cron at `/api/cron/delete-accounts` detaches a CR from its class
  instead of deleting the roster and attendance, and cleans `staff`, `deptStaff`,
  `deptClasses`, `tgClasses` and `usernames`.
