/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/generated-username.ts — SUPABASE VERSION.
 *
 * FIREBASE ROLLBACK NOTE:
 *   Firestore collection `usernameCounters` -> Postgres table
 *   `username_counters` (prefix primary key); `usernames` stays `usernames`.
 *   Restore the FieldPath/adminDb() version from git to roll back.
 */

/**
 * Generated-username engine.
 * Preferred path: college+role+3-digit counter, checked in batches.
 * Fallback: random free 001-999 WITHOUT updating the counter (reused).
 */

import { supabaseAdmin } from "@/lib/supabase/server";
import { ApiError } from "@/lib/server/auth";
import { getCollege, getSection } from "@/lib/server/org";
import { getRow } from "./db-helpers";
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

// Helper function `resolvePrefix`.
async function resolvePrefix(input: UsernameInput) {
  // Prefer explicit collegeId; if only a section is given, look up its college.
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
 * Check up to 30 candidate ids per query instead of one get() each.
 * `username_counters` was often 300+ behind, so the old loop caused hundreds of
 * sequential network reads on every create dialog and account creation.
 */
async function firstFreeNumber(prefix: string, candidates: number[]): Promise<number | undefined> {
  // Map: lowercase username -> candidate number. Titles are case-insensitive.
  const byName = new Map<string, number>();
  for (const candidate of candidates) {
    byName.set(formatGeneratedUsername(prefix, candidate).toLowerCase(), candidate);
  }

  const names = [...byName.keys()];
  for (let index = 0; index < names.length; index += 30) {
    const chunk = names.slice(index, index + 30);
    // Firestore: where(FieldPath.documentId(), "in", chunk).
    // Postgres: primary-key `username` IN (...).
    const { data, error } = await supabaseAdmin()
      .from("usernames")
      .select("username")
      .in("username", chunk);
    if (error) throw new Error(error.message);
    // Any row that exists means that username is taken -> remove from candidates.
    (data ?? []).forEach((row: { username?: string }) => {
      const taken = String(row.username ?? "").toLowerCase();
      if (taken) byName.delete(taken);
    });
  }

  // Map keeps insertion order, so the first remaining entry is the preferred
  // candidate (lowest free sequence normally, first free random in fallback).
  return byName.values().next().value;
}

/**
 * Get the next FREE username (read-only; never writes the counter here).
 * Strategy:
 *   1. Try sequential candidates from the counter in batches of 30.
 *   2. If counter > 999, try random 001-999 numbers until a free one is found.
 *      That path returns `reused: true` so the caller must NOT advance the counter.
 * Only 3-digit numbers are used; no 4-digit usernames.
 */
export async function getNextUsername(input: UsernameInput) {
  const prefix = await resolvePrefix(input);
  // Read the current counter; it may lag behind real usage, so we verify each candidate.
  const counter = await getRow("username_counters", "prefix", prefix);
  let sequence = Number(counter?.next ?? 1);

  // Loop in batches until a free number is found (or the whole range is exhausted).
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
        const free = await firstFreeNumber(prefix, candidates);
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
    const free = await firstFreeNumber(prefix, candidates);
    if (free !== undefined) {
      const username = formatGeneratedUsername(prefix, free).toLowerCase();
      return { username, prefix, sequence: free, reused: false };
    }
    // All 30 were taken; jump the local search window forward.
    sequence += candidates.length;
  }
}

/** Call inside the account-creation write path so the number advances only on success. */
export function counterUpdate(prefix: string, sequence: number) {
  return {
    // `prefix` is the primary key of username_counters (needed for upsert).
    prefix,
    next: sequence + 1,
    updated_at: new Date().toISOString(),
  };
}
