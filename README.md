# COLLEGE ATTENDANCE

Multi-college attendance management platform for administrators, HODs, Teacher
Guardians (TG), Class Representatives (CR) and students.

**Administrator → HOD → Teacher Guardian (TG) → Class Representative (CR)**

Every section keeps one shared attendance record. Multiple CRs assigned to one
section see and edit the same live record (saved through a Firestore
transaction with edit history). TGs supervise assigned sections, HODs oversee a
branch, and admins operate colleges, branches and accounts across the platform.

Built with Next.js (App Router), Tailwind CSS, shadcn-style UI components, Recharts
and Firebase (Authentication + Cloud Firestore), plus the Firebase Admin SDK for
server-side account management.

## Features

- Five role-based dashboards: Super Admin, HOD, TG, CR and Student
- Multi-college and multi-branch hierarchy created from the admin console
- HOD creates TGs; HOD and TG can create CRs and add/edit students
- CRs mark and edit attendance without separate approval; shared section record
- Attendance writes go through `/api/attendance` inside a Firestore transaction,
  producing edit history in `attendance_history` and activity entries
- Live attendance via Firestore `onSnapshot` (real-time shared records)
- Students sign in with their roll number; the initial password is the roll
  number (zero-padded to six characters) and must be changed after first login
- Reports and analytics: daily / weekly / monthly trends, per branch, college,
  section and student
- Profile, settings and forced password change flows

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
