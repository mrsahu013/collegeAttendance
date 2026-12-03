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

/** Read-only preview: does not consume the counter. */
export async function previewGeneratedUsername(input: UsernameInput) {
  const prefix = await resolvePrefix(input);
  const snap = await adminDb().doc(`usernameCounters/${prefix}`).get();
  const next = Number(snap.data()?.next ?? 1);
  return { username: formatGeneratedUsername(prefix, next).toLowerCase(), prefix, next };
}

/**
 * Generates usernames like 0133T03001 from a server-side counter.
 * Same names / branches never collide: the 3-digit part always advances.
 */
export async function generateUsername(input: UsernameInput) {
  const prefix = await resolvePrefix(input);
  const db = adminDb();
  const counterRef = db.doc(`usernameCounters/${prefix}`);

  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(counterRef);
    let next = Number(snap.data()?.next ?? 1);

    for (;;) {
      const username = formatGeneratedUsername(prefix, next);
      const existing = await transaction.get(db.doc(`usernames/${username}`));
      if (!existing.exists) {
        transaction.set(
          counterRef,
          { next: next + 1, updatedAt: new Date() },
          { merge: true },
        );
        return username.toLowerCase();
      }
      next += 1;
      if (next > 999) {
        throw new ApiError("Username sequence is full for this role. Contact admin.");
      }
    }
  });
}
