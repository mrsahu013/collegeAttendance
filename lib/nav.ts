/**
 * Developer note: Shared project module.
 * File: lib/nav.ts
 */

/**
 * Navigation configuration.
 * Defines sidebar groups and tab links for every role.
 * Tab links use ?tab=... query on the same dashboard page.
 * Also defines accountNav: /profile, /settings, /change-password.
 */

import {
  Activity,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  LockKeyhole,
  Settings,
  Trash2,
  UserCog,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "./types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  tab?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const roleMeta: Record<
  Role,
  { label: string; short: string; description: string; accent: string }
> = {
  admin: {
    label: "Super Admin",
    short: "Admin",
    description: "All colleges, accounts and platform analytics",
    accent: "from-violet-500 to-indigo-600",
  },
  hod: {
    label: "Head of Department",
    short: "HOD",
    description: "Your department, teachers and student records",
    accent: "from-blue-500 to-cyan-500",
  },
  tg: {
    label: "Teacher Guardian",
    short: "TG",
    description: "Your assigned classes, CRs and attendance",
    accent: "from-cyan-500 to-teal-500",
  },
  cr: {
    label: "Class Representative",
    short: "CR",
    description: "Shared class attendance with your co-CR",
    accent: "from-emerald-500 to-green-600",
  },
  student: {
    label: "Student",
    short: "Student",
    description: "Your attendance, subjects and reports",
    accent: "from-amber-500 to-orange-600",
  },
  parent: {
    label: "Parent / Guardian",
    short: "Parent",
    description: "Read-only view of your child's attendance",
    accent: "from-rose-500 to-pink-600",
  },
};

/**
 * Navigation is grouped by the question each role is answering.
 * This keeps the sidebar easy to explain: set up → manage people →
 * mark attendance → read reports.
 */
export const navGroups: Record<Role, NavGroup[]> = {
  admin: [
    {
      label: "Command centre",
      items: [
        { label: "Overview", href: "/admin", icon: LayoutDashboard },
        { label: "Control", href: "/admin?tab=control", icon: Settings, tab: "control" },
        {
          label: "User activity",
          href: "/admin?tab=activity",
          icon: Activity,
          tab: "activity",
        },
        {
          label: "All accounts",
          href: "/admin?tab=accounts",
          icon: UserRound,
          tab: "accounts",
        },
        {
          label: "Danger zone",
          href: "/admin?tab=reset",
          icon: Trash2,
          tab: "reset",
        },
      ],
    },
    {
      label: "Campus setup",
      items: [
        {
          label: "Colleges & branches",
          href: "/admin?tab=colleges",
          icon: Building2,
          tab: "colleges",
        },
        {
          label: "HOD accounts",
          href: "/admin?tab=hods",
          icon: UserCog,
          tab: "hods",
        },
      ],
    },
  ],
  hod: [
    {
      label: "Department",
      items: [{ label: "Overview", href: "/hod", icon: LayoutDashboard }],
    },
    {
      label: "People",
      items: [
        { label: "Teachers", href: "/hod?tab=teachers", icon: UserCog, tab: "teachers" },
        { label: "Students", href: "/hod?tab=students", icon: UserRound, tab: "students" },
        { label: "Parents", href: "/hod?tab=parents", icon: Users, tab: "parents" },
      ],
    },
    {
      label: "Academics",
      items: [
        {
          label: "Classes & sections",
          href: "/hod?tab=classes",
          icon: GraduationCap,
          tab: "classes",
        },
      ],
    },
    {
      label: "Attendance",
      items: [
        {
          label: "Student attendance",
          href: "/hod?tab=student-attendance",
          icon: ClipboardCheck,
          tab: "student-attendance",
        },
        { label: "Reports & exports", href: "/hod?tab=reports", icon: FileText, tab: "reports" },
        { label: "Archive data", href: "/hod?tab=archive", icon: History, tab: "archive" },
      ],
    },
  ],
  tg: [
    {
      label: "Teaching",
      items: [
        { label: "Overview", href: "/tg", icon: LayoutDashboard },
        { label: "My classes", href: "/tg?tab=classes", icon: GraduationCap, tab: "classes" },
      ],
    },
    {
      label: "People",
      items: [
        { label: "CR accounts", href: "/tg?tab=crs", icon: UserCog, tab: "crs" },
        { label: "Students", href: "/tg?tab=students", icon: Users, tab: "students" },
        { label: "Parents", href: "/tg?tab=parents", icon: UserRound, tab: "parents" },
      ],
    },
    {
      label: "Attendance",
      items: [
        {
          label: "Student attendance",
          href: "/tg?tab=student-attendance",
          icon: Users,
          tab: "student-attendance",
        },
        {
          label: "Report and export",
          href: "/tg?tab=attendance",
          icon: ClipboardCheck,
          tab: "attendance",
        },
      ],
    },
  ],
  cr: [
    {
      label: "Daily work",
      items: [
        {
          label: "Mark attendance",
          href: "/cr?tab=attendance",
          icon: ClipboardCheck,
          tab: "attendance",
        },
      ],
    },
    {
      label: "Class",
      items: [
        { label: "Students", href: "/cr?tab=students", icon: Users, tab: "students" },
        { label: "Edit history", href: "/cr?tab=history", icon: History, tab: "history" },
      ],
    },
    {
      label: "Insights",
      items: [{ label: "Class reports", href: "/cr?tab=reports", icon: FileText, tab: "reports" }],
    },
  ],
  student: [
    {
      label: "My attendance",
      items: [
        { label: "Overview", href: "/student", icon: LayoutDashboard },
        { label: "Calendar", href: "/student?tab=calendar", icon: CalendarDays, tab: "calendar" },
      ],
    },
    {
      label: "Records",
      items: [
        { label: "Subject records", href: "/student?tab=records", icon: BookOpen, tab: "records" },
        { label: "Reports", href: "/student?tab=reports", icon: FileText, tab: "reports" },
      ],
    },
  ],
  parent: [
    {
      label: "My child",
      items: [{ label: "Overview", href: "/parent", icon: LayoutDashboard }],
    },
    {
      label: "Read-only records",
      items: [
        { label: "Attendance", href: "/parent?tab=records", icon: CalendarDays, tab: "records" },
        { label: "Summary", href: "/parent?tab=reports", icon: FileText, tab: "reports" },
      ],
    },
  ],
};

// Helper function `flatten`.
function flatten(groups: NavGroup[]) {
  return groups.flatMap((group) => group.items);
}

/** Flat list kept for search / command palette use. */
export const navItems: Record<Role, NavItem[]> = {
  admin: flatten(navGroups.admin),
  hod: flatten(navGroups.hod),
  tg: flatten(navGroups.tg),
  cr: flatten(navGroups.cr),
  student: flatten(navGroups.student),
  parent: flatten(navGroups.parent),
};

export const accountNav: NavItem[] = [
  { label: "Profile", href: "/profile", icon: UserRound },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "Change password", href: "/change-password", icon: LockKeyhole },
];
