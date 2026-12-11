/**
 * Generated-username engine.
 * Preferred path: college+role+3-digit counter, checked in batches.
 * Fallback: random free 001-999 WITHOUT updating the counter (reused).
 */

import { FieldPath } from "firebase-admin/firestore";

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
 * Check up to 30 candidate ids per Firestore query instead of one get() each.
 * `usernameCounters` was often 300+ behind, so the old loop caused hundreds of
 * sequential network reads on every create dialog and account creation.
 */
async function firstFreeNumber(
  db: ReturnType<typeof adminDb>,
  prefix: string,
  candidates: number[],
): Promise<number | undefined> {
  const byName = new Map<string, number>();
  for (const candidate of candidates) {
    byName.set(formatGeneratedUsername(prefix, candidate).toLowerCase(), candidate);
  }

  const names = [...byName.keys()];
  for (let index = 0; index < names.length; index += 30) {
    const chunk = names.slice(index, index + 30);
    const snap = await db
      .collection("usernames")
      .where(FieldPath.documentId(), "in", chunk)
      .get();
    snap.docs.forEach((doc) => byName.delete(doc.id));
  }

  // Map keeps insertion order, so the first remaining entry is the preferred
  // candidate (lowest free sequence normally, first free random in fallback).
  return byName.values().next().value;
}

/**
 * Read-only: shows the next free candidate without consuming the counter.
 * 001–999 only; no 4-digit usernames. When the counter has passed 999 we try
 * random numbers, checking `usernames/{username}` in batches, until a deleted
 * or otherwise free number is found. The counter is never changed by that path.
 */
/**
 * Try a batch of sequential candidates first (fast, predictable).
 * If the whole 001-999 range is taken, pick a random free number and
 * mark it `reused` so the counter is NOT advanced.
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
        const candidates: number[] = [];
        while (candidates.length < 30 && tried.size < 999) {
          const candidate = Math.floor(Math.random() * 999) + 1;
          if (tried.has(candidate)) continue;
          tried.add(candidate);
          candidates.push(candidate);
        }
        const free = await firstFreeNumber(db, prefix, candidates);
        if (free !== undefined) {
          const username = formatGeneratedUsername(prefix, free).toLowerCase();
          return { username, prefix, sequence: free, reused: true };
        }
      }
      throw new ApiError("Username limit (999) reached for this role. Contact admin.");
    }

    const candidates = Array.from(
      { length: Math.min(30, 1000 - sequence) },
      (_, index) => sequence + index,
    );
    const free = await firstFreeNumber(db, prefix, candidates);
    if (free !== undefined) {
      const username = formatGeneratedUsername(prefix, free).toLowerCase();
      return { username, prefix, sequence: free, reused: false };
    }
    sequence += candidates.length;
  }
}

/** Call inside the account-creation transaction so the number advances only on success. */
export function counterUpdate(prefix: string, sequence: number) {
  return {
    next: sequence + 1,
    updatedAt: new Date(),
  };
}
