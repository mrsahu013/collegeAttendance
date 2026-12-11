/**
 * Shared formatting helpers.
 * batchContextLabel() -> "batch · branch · sem · section".
 * cleanSectionLabel() removes duplicated prefixes from section names.
 */

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN").format(value);
}

export function formatPercent(value: number) {
  return `${Math.round(value)}%`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function formatDate(value: string | Date | { toDate?: () => Date }) {
  const date = typeof value === "string" ? new Date(value) : value;
  const d: Date =
    date && typeof (date as { toDate?: () => Date }).toDate === "function"
      ? (date as { toDate: () => Date }).toDate()
      : (date as Date);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Display a stored YYYY-MM-DD string as DD/MM/YYYY without timezone shifts. */
export function formatISODate(value?: string | null) {
  const iso = String(value ?? "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Collapse stored "D - D" style labels so a repeated class/section shows once. */
export function cleanSectionLabel(value?: string | null): string {
  const parts = String(value ?? "")
    .split(/\s+[·-]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length
    ? parts.filter((part, index) => parts.indexOf(part) === index).join(" · ")
    : "—";
}

/** e.g. "2025 · CSIT · Sem 3 · D" — used on attendance and reports. */
export function batchContextLabel(input: {
  batch?: string | null;
  branchCode?: string | null;
  branchName?: string | null;
  semester?: number | null;
  sectionName?: string | null;
}) {
  return [
    String(input.batch ?? "").trim() || null,
    String(input.branchCode ?? "").trim() || String(input.branchName ?? "").trim() || null,
    input.semester ? `Sem ${input.semester}` : null,
    cleanSectionLabel(input.sectionName),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function toISODate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function todayISO() {
  return toISODate(new Date());
}
