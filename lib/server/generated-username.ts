import { adminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/server/auth";
import { getBranch, getCollege, getSection } from "@/lib/server/org";
import {
  formatGeneratedUsername,
  usernamePrefix,
  type GeneratedRole,
} from "@/lib/generated-username";

type UsernameInput = {
  collegeId?: string;
  branchId?: string;
  role: GeneratedRole;
  sectionId?: string;
};

async function resolvePrefix(input: UsernameInput) {
  let collegeId = String(input.collegeId ?? "");
  let branchId = String(input.branchId ?? "");
  let sectionName = "";

  if (input.sectionId) {
    const section = await getSection(input.sectionId);
    sectionName = String(section.name ?? "");
    collegeId = collegeId || String(section.collegeId ?? "");
    branchId = branchId || String(section.branchId ?? "");
  }
  if (!collegeId || !branchId) {
    throw new ApiError("College and branch are required to generate a username.");
  }

  const [college, branch] = await Promise.all([
    getCollege(collegeId),
    getBranch(branchId),
  ]);
  return usernamePrefix({
    collegeCode: String(college.code ?? ""),
    branchCode: String(branch.code ?? ""),
    role: input.role,
    sectionName,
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
 * Generates usernames like 0133TCSA001 from a server-side counter.
 * Same names / same sections never collide: the 3-digit part always advances.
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
        throw new ApiError("Username sequence is full for this section. Contact admin.");
      }
    }
  });
}
