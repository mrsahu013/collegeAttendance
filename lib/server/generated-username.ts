import { adminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/server/auth";
import { getBranch, getCollege, getSection } from "@/lib/server/org";
import {
  formatGeneratedUsername,
  usernamePrefix,
  type GeneratedRole,
} from "@/lib/generated-username";

/**
 * Generates usernames like 0133TCSA001 from a server-side counter.
 * Same names / same sections never collide: the 3-digit part always advances.
 */
export async function generateUsername(input: {
  collegeId: string;
  branchId: string;
  role: GeneratedRole;
  sectionId?: string;
}) {
  const [college, branch, section] = await Promise.all([
    getCollege(input.collegeId),
    getBranch(input.branchId),
    input.sectionId ? getSection(input.sectionId) : Promise.resolve(null),
  ]);

  const prefix = usernamePrefix({
    collegeCode: String(college.code ?? ""),
    branchCode: String(branch.code ?? ""),
    role: input.role,
    sectionName: section ? String(section.name ?? "") : undefined,
  });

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
