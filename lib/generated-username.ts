/**
 * Developer note: Shared project module.
 * File: lib/generated-username.ts
 */

/** Structured username format: <college><role-code><3-digit counter>. */
export type GeneratedRole = "hod" | "tg" | "cr" | "parent";

const ROLE_CODE: Record<GeneratedRole, string> = {
  hod: "H02",
  tg: "T03",
  cr: "C04",
  parent: "P05",
};

// Mapper/formatter: converts data into a display or app shape: `cleanCollege`.
function cleanCollege(value: unknown) {
  const text = String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  return text || "COL";
}

/** e.g. 0133 + T03 = 0133T03 prefix; final username: 0133T03001 */
export function usernamePrefix(input: { collegeCode: string; role: GeneratedRole }) {
  return `${cleanCollege(input.collegeCode)}${ROLE_CODE[input.role] ?? "C04"}`;
}

// Mapper/formatter: converts data into a display or app shape: `formatGeneratedUsername`.
export function formatGeneratedUsername(prefix: string, sequence: number) {
  return `${prefix}${String(sequence).padStart(3, "0")}`;
}
