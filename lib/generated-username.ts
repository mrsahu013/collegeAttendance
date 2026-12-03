/** Structured username format: <college><role><branch><section><nnn>. */
export type GeneratedRole = "hod" | "tg" | "cr" | "parent";

const ROLE_CODE: Record<GeneratedRole, string> = {
  hod: "H",
  tg: "T",
  cr: "C",
  parent: "P",
};

function clean(value: unknown, max: number, fallback = "0") {
  const text = String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, max);
  return text || fallback;
}

export function usernamePrefix(input: {
  collegeCode: string;
  branchCode: string;
  role: GeneratedRole;
  sectionName?: string;
}) {
  const section =
    input.role === "hod"
      ? "0"
      : (String(input.sectionName ?? "")
          .toUpperCase()
          .split(/[^A-Z0-9]+/)
          .filter(Boolean)
          .pop()?.[0] ?? "0");
  return `${clean(input.collegeCode, 4)}${ROLE_CODE[input.role]}${clean(input.branchCode, 2)}${section}`;
}

export function formatGeneratedUsername(prefix: string, sequence: number) {
  return `${prefix}${String(sequence).padStart(3, "0")}`;
}
