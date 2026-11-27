// lib/roles.js
// Client-safe helpers for the admin -> HOD -> TG -> CR hierarchy.

// Username accounts get an internal, non-deliverable email address.
// The user only ever sees/uses the username.
export const LOGIN_DOMAIN = "students.invalid";
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export const ROLE_LABEL = {
  admin: "Administrator",
  hod: "Head of Department",
  tg: "Teacher Guardian",
  cr: "Class Representative",
};

export const ROLE_SHORT = { admin: "Admin", hod: "HOD", tg: "TG", cr: "CR" };

export const normalizeUsername = (v) => String(v || "").trim().toLowerCase();
export const isUsername = (v) => !String(v || "").includes("@");
export const loginEmailFor = (v) => `${normalizeUsername(v)}@${LOGIN_DOMAIN}`;

export const resolveLoginEmail = (v) => {
  const raw = String(v || "").trim();
  return raw.includes("@") ? raw : loginEmailFor(raw);
};

export const isSyntheticEmail = (email) =>
  String(email || "").toLowerCase().endsWith(`@${LOGIN_DOMAIN}`);

export const displayLogin = ({ username, email } = {}) =>
  username ? `@${username}` : email || "";

export const slugKey = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "unknown";

export const deptKeyFor = (collegeName, branch) =>
  `${slugKey(collegeName)}~${slugKey(branch)}`;

export const classKeyFor = (deptKey, section) =>
  `${deptKey}~${slugKey(section)}`;

export const roleHome = (role) =>
  role === "admin"
    ? "/admin"
    : role === "hod"
      ? "/branch"
      : role === "tg"
        ? "/team"
        : "/";

export const canManageClass = ({ role, staff, user, profile }) => {
  if (!user || !profile) return false;
  if (role === "admin") return true;
  if (role === "hod")
    return !!staff?.deptKey && staff.deptKey === profile.deptKey;
  if (role === "tg") return !!profile.tgUid && profile.tgUid === user.uid;
  if (role === "cr") return !!profile.crUid && profile.crUid === user.uid;
  return false;
};
