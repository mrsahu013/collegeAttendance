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
 * 001–999 only; no 4-digit usernames. When the counter has passed 999 we try
 * random numbers, checking `usernames/{username}` first, until a deleted/free
 * number is found. The counter is never changed by that fallback.
 */
export async function getNextUsername(input: UsernameInput) {
  const prefix = await resolvePrefix(input);
  const db = adminDb();
  const snap = await db.doc(`usernameCounters/${prefix}`).get();
  let sequence = Number(snap.data()?.next ?? 1);

  for (;;) {
    if (sequence > 999) {
      // Counter exhausted: suggest a random, currently unused 3-digit number.
      // `reused: true` tells the caller NOT to advance the counter.
      const tried = new Set<number>();
      while (tried.size < 999) {
        const candidate = Math.floor(Math.random() * 999) + 1;
        if (tried.has(candidate)) continue;
        tried.add(candidate);

        const username = formatGeneratedUsername(prefix, candidate).toLowerCase();
        const existing = await db.doc(`usernames/${username}`).get();
        if (!existing.exists) {
          return { username, prefix, sequence: candidate, reused: true };
        }
      }
      throw new ApiError("Username limit (999) reached for this role. Contact admin.");
    }
    const username = formatGeneratedUsername(prefix, sequence).toLowerCase();
    const existing = await db.doc(`usernames/${username}`).get();
    if (!existing.exists) {
      return { username, prefix, sequence, reused: false };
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
