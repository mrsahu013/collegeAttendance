import { adminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/server/auth";
import { getCollege, getSection } from "@/lib/server/org";
import {
  formatGeneratedUsername,
  usernamePrefix,
  type GeneratedRole,
} from "@/lib/generated-username";

type UsernameInput = {
  collegeId?: string;
  role: GeneratedRole;
  sectionId?: string;
};

async function resolvePrefix(input: UsernameInput) {
  let collegeId = String(input.collegeId ?? "");
  if (input.sectionId) {
    const section = await getSection(input.sectionId);
    collegeId = collegeId || String(section.collegeId ?? "");
  }
  if (!collegeId) {
    throw new ApiError("College is required to generate a username.");
  }
  const college = await getCollege(collegeId);
  return usernamePrefix({
    collegeCode: String(college.code ?? ""),
    role: input.role,
  });
}

/**
 * Read-only: shows the next free candidate without consuming the counter.
 * 001–999 only; no 4-digit usernames.
 */
export async function getNextUsername(input: UsernameInput) {
  const prefix = await resolvePrefix(input);
  const db = adminDb();
  const snap = await db.doc(`usernameCounters/${prefix}`).get();
  let sequence = Number(snap.data()?.next ?? 1);

  for (;;) {
    if (sequence > 999) {
      throw new ApiError("Username limit (999) reached for this role. Contact admin.");
    }
    const username = formatGeneratedUsername(prefix, sequence).toLowerCase();
    const existing = await db.doc(`usernames/${username}`).get();
    if (!existing.exists) {
      return { username, prefix, sequence };
    }
    sequence += 1;
  }
}

/** Call inside the account-creation transaction so the number advances only on success. */
export function counterUpdate(prefix: string, sequence: number) {
  return {
    next: sequence + 1,
    updatedAt: new Date(),
  };
}
