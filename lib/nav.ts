import {
  Activity,
  BarChart3,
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
};

export const navItems: Record<Role, NavItem[]> = {
  admin: [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Colleges", href: "/admin?tab=colleges", icon: Building2, tab: "colleges" },
    { label: "HOD accounts", href: "/admin?tab=hods", icon: UserCog, tab: "hods" },
    { label: "Analytics", href: "/admin?tab=analytics", icon: BarChart3, tab: "analytics" },
    { label: "Activity log", href: "/admin?tab=activity", icon: Activity, tab: "activity" },
  ],
  hod: [
    { label: "Overview", href: "/hod", icon: LayoutDashboard },
    { label: "Teachers", href: "/hod?tab=teachers", icon: Users, tab: "teachers" },
    { label: "Classes", href: "/hod?tab=classes", icon: GraduationCap, tab: "classes" },
    { label: "Students", href: "/hod?tab=students", icon: UserRound, tab: "students" },
    { label: "Reports", href: "/hod?tab=reports", icon: FileText, tab: "reports" },
  ],
  tg: [
    { label: "Overview", href: "/tg", icon: LayoutDashboard },
    { label: "My classes", href: "/tg?tab=classes", icon: GraduationCap, tab: "classes" },
    { label: "CR accounts", href: "/tg?tab=crs", icon: UserCog, tab: "crs" },
    { label: "Students", href: "/tg?tab=students", icon: Users, tab: "students" },
    { label: "Attendance", href: "/tg?tab=attendance", icon: ClipboardCheck, tab: "attendance" },
  ],
  cr: [
    { label: "Attendance", href: "/cr?tab=attendance", icon: ClipboardCheck, tab: "attendance" },
    { label: "Students", href: "/cr?tab=students", icon: Users, tab: "students" },
    { label: "History", href: "/cr?tab=history", icon: History, tab: "history" },
    { label: "Reports", href: "/cr?tab=reports", icon: FileText, tab: "reports" },
  ],
  student: [
    { label: "Overview", href: "/student", icon: LayoutDashboard },
    { label: "Calendar", href: "/student?tab=calendar", icon: CalendarDays, tab: "calendar" },
    { label: "Records", href: "/student?tab=records", icon: BookOpen, tab: "records" },
    { label: "Reports", href: "/student?tab=reports", icon: FileText, tab: "reports" },
  ],
};

export const accountNav: NavItem[] = [
  { label: "Profile", href: "/profile", icon: UserRound },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "Change password", href: "/change-password", icon: LockKeyhole },
];
