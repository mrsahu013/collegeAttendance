-- ============================================================================
-- COLLEGE ATTENDANCE — Supabase / PostgreSQL schema
-- Migration target for the Firebase/Firestore version.
-- FIREBASE ROLLBACK NOTE:
--   Original Firestore collections mapped 1:1 to these tables:
--   users, usernames, usernameCounters, colleges, branches, classes, sections,
--   students, attendance, attendance_history, attendance_archive, notifications,
--   weekly_reports, periods, tg_assignments, cr_assignments, activity_logs.
--   See docs/SUPABASE-MIGRATION.md for rollback to Firebase.
-- Run this whole file in Supabase Dashboard > SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.users (
  uid uuid primary key,
  name text not null default 'Unnamed',
  username text unique,
  role text not null default 'student',
  email text,
  status text not null default 'active',
  must_change_password boolean not null default false,
  college_id text,
  college_name text,
  branch_id text,
  branch_name text,
  class_id text,
  section_id text,
  section_name text,
  linked_student_id text,
  linked_student_name text,
  roll_number text,
  batch text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.usernames (
  username text primary key,
  uid uuid not null,
  email text not null,
  role text not null,
  created_at timestamptz default now()
);

create table if not exists public.username_counters (
  prefix text primary key,
  next integer not null default 1,
  updated_at timestamptz default now()
);

create table if not exists public.colleges (
  id text primary key,
  name text not null,
  code text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.branches (
  id text primary key,
  college_id text not null,
  name text not null,
  code text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.classes (
  id text primary key,
  college_id text,
  branch_id text,
  name text not null,
  semester integer not null default 1 check (semester between 1 and 8),
  year text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.sections (
  id text primary key,
  college_id text,
  branch_id text,
  class_id text not null,
  name text not null,
  batch text,
  tg_uids text[] not null default '{}',
  cr_uids text[] not null default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.students (
  id text primary key,
  college_id text,
  branch_id text,
  class_id text,
  section_id text not null,
  name text not null,
  roll_number text not null,
  batch text,
  email text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.periods (
  id text primary key,
  section_id text not null,
  name text not null,
  "order" integer not null default 0
);

create table if not exists public.attendance (
  id text primary key,
  college_id text,
  branch_id text,
  class_id text,
  section_id text not null,
  semester integer not null default 1,
  batch text,
  label text,
  date date not null,
  period_id text,
  period_name text,
  records jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_by_name text,
  version integer not null default 1,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.attendance_history (
  id uuid primary key default gen_random_uuid(),
  attendance_id text not null,
  section_id text not null,
  college_id text,
  branch_id text,
  semester integer,
  batch text,
  date date,
  period_id text,
  period_name text,
  actor_uid text,
  actor_name text,
  action text,
  changes jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);

create table if not exists public.attendance_archive (
  id text primary key,
  section_id text not null,
  college_id text,
  branch_id text,
  class_id text,
  semester integer,
  archived_semester integer,
  batch text,
  date date,
  records jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  archived_at timestamptz default now()
);

create table if not exists public.notifications (
  id text primary key,
  student_id text not null,
  section_id text,
  week text,
  type text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz default now()
);

create table if not exists public.weekly_reports (
  id text primary key,
  branch_id text not null,
  week text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz default now()
);

create table if not exists public.tg_assignments (
  id text primary key,
  section_id text not null,
  tg_uid text not null
);

create table if not exists public.cr_assignments (
  id text primary key,
  section_id text not null,
  cr_uid text not null
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_uid text,
  actor_name text,
  role text,
  action text not null,
  target text,
  category text,
  college_id text,
  branch_id text,
  created_at timestamptz default now()
);

create index if not exists idx_attendance_section_date on public.attendance(section_id, date desc);
create index if not exists idx_attendance_class on public.attendance(class_id);
create index if not exists idx_attendance_branch on public.attendance(branch_id);
create index if not exists idx_attendance_archive_section on public.attendance_archive(section_id, archived_semester);
create index if not exists idx_attendance_archive_branch on public.attendance_archive(branch_id);
create index if not exists idx_history_section on public.attendance_history(section_id, created_at desc);
create index if not exists idx_students_section on public.students(section_id);
create index if not exists idx_sections_class on public.sections(class_id);
create index if not exists idx_users_role on public.users(role);
create index if not exists idx_activity_created on public.activity_logs(created_at desc);

-- Realtime tables used by onSnapshot-equivalent subscriptions.
alter publication supabase_realtime add table public.attendance;
alter publication supabase_realtime add table public.students;
alter publication supabase_realtime add table public.sections;
alter publication supabase_realtime add table public.classes;
alter publication supabase_realtime add table public.users;
alter publication supabase_realtime add table public.attendance_archive;

-- ---------------------------------------------------------------------------
-- RLS: server uses secret key (bypasses RLS). Browser uses anon/publishable key.
-- Allow authenticated reads for dashboards; allow anon read of usernames for login.
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.usernames enable row level security;
alter table public.username_counters enable row level security;
alter table public.colleges enable row level security;
alter table public.branches enable row level security;
alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.students enable row level security;
alter table public.periods enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_history enable row level security;
alter table public.attendance_archive enable row level security;
alter table public.notifications enable row level security;
alter table public.weekly_reports enable row level security;
alter table public.tg_assignments enable row level security;
alter table public.cr_assignments enable row level security;
alter table public.activity_logs enable row level security;

create policy "users_select_auth" on public.users for select to authenticated using (true);
create policy "usernames_select_auth" on public.usernames for select to authenticated using (true);
create policy "usernames_select_anon" on public.usernames for select to anon using (true);
create policy "username_counters_select_auth" on public.username_counters for select to authenticated using (true);
create policy "colleges_select_auth" on public.colleges for select to authenticated using (true);
create policy "branches_select_auth" on public.branches for select to authenticated using (true);
create policy "classes_select_auth" on public.classes for select to authenticated using (true);
create policy "sections_select_auth" on public.sections for select to authenticated using (true);
create policy "students_select_auth" on public.students for select to authenticated using (true);
create policy "periods_select_auth" on public.periods for select to authenticated using (true);
create policy "attendance_select_auth" on public.attendance for select to authenticated using (true);
create policy "attendance_history_select_auth" on public.attendance_history for select to authenticated using (true);
create policy "attendance_archive_select_auth" on public.attendance_archive for select to authenticated using (true);
create policy "notifications_select_auth" on public.notifications for select to authenticated using (true);
create policy "weekly_reports_select_auth" on public.weekly_reports for select to authenticated using (true);
create policy "tg_assignments_select_auth" on public.tg_assignments for select to authenticated using (true);
create policy "cr_assignments_select_auth" on public.cr_assignments for select to authenticated using (true);
create policy "activity_logs_select_auth" on public.activity_logs for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Platform settings: Super Admin controls these at /admin?tab=control.
-- Values are read at runtime, so no redeploy is needed after a change.
-- ---------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now(),
  updated_by text
);

insert into public.platform_settings (key, value) values
  ('attendance_start_minutes', '480'::jsonb),
  ('attendance_end_minutes', '900'::jsonb),
  ('attendance_minimum', '60'::jsonb),
  ('attendance_alert', '75'::jsonb),
  ('attendance_excellent', '85'::jsonb),
  ('marking_paused', 'false'::jsonb),
  ('maintenance_banner', '""'::jsonb)
on conflict (key) do nothing;

alter table public.platform_settings enable row level security;
create policy "platform_settings_select_anon" on public.platform_settings for select to anon using (true);
create policy "platform_settings_select_auth" on public.platform_settings for select to authenticated using (true);
