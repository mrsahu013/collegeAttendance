/**
 * Developer note: API route (server endpoint). Validates auth/role, then performs DB work.
 * File: app/api/accounts/parents/bulk/route.ts
 */

/**
 * Bulk parent creation for TG (also allowed for HOD/Admin).
 * Request rows: { rollNumber, fatherName, fatherMobile }.
 * The roll number is checked against students in the caller's scope first.
 * Username/password for the new parent are the father's mobile number.
 * `checkOnly: true` previews matches without creating anything.
 */

import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/server";
import { createAccount } from "@/lib/server/accounts";
import {
  ApiError,
  handleApiError,
  logActivity,
  normalizeUsername,
  requireRole,
  requireUser,
} from "@/lib/server/auth";
import { getRow, getRows, type Row } from "@/lib/server/db-helpers";
import type { UserProfile } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ParentEntry {
  rollNumber: string;
  fatherName: string;
  fatherMobile: string;
}

interface RowResult {
  row: number;
  rollNumber: string;
  ok: boolean;
  student?: { id: string; name: string; sectionId: string; sectionName: string };
  username?: string;
  error?: string;
}

const MAX_ROWS = 100;

/** Section ids a TG is allowed to touch (sections.tg_uids contains the uid). */
async function assignedSectionIds(uid: string): Promise<Set<string>> {
  const { data, error } = await supabaseAdmin()
    .from("sections")
    .select("id")
    .contains("tg_uids", [uid]);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => String((row as Row).id)));
}

/** Find a roll number inside the caller's scope. Ambiguous rolls are rejected. */
async function findStudent(caller: UserProfile, rollNumber: string): Promise<Row | null> {
  const roll = rollNumber.trim().toLowerCase();
  const { data, error } = await supabaseAdmin()
    .from("students")
    .select("*")
    .ilike("roll_number", roll);
  if (error) throw new Error(error.message);

  let matches = (data ?? []) as Row[];
  if (caller.role === "tg") {
    const allowed = await assignedSectionIds(caller.uid);
    matches = matches.filter((student) => allowed.has(String(student.section_id ?? "")));
  } else if (caller.role === "hod") {
    matches = matches.filter(
      (student) => String(student.branch_id ?? "") === String(caller.branchId ?? ""),
    );
  }

  if (matches.length > 1) {
    throw new ApiError(
      `Roll number ${rollNumber} exists in more than one section. Add this parent manually.`,
    );
  }
  return matches[0] ?? null;
}

// HTTP handler `POST` for this route.
export async function POST(request: Request) {
  try {
    const caller = await requireUser(request);
    requireRole(caller.profile, ["admin", "hod", "tg"]);

    const body = (await request.json()) as Record<string, unknown>;
    const checkOnly = body.checkOnly === true;
    if (!Array.isArray(body.entries) || body.entries.length === 0) {
      throw new ApiError("Enter at least one parent row.");
    }
    if (body.entries.length > MAX_ROWS) {
      throw new ApiError(`Enter up to ${MAX_ROWS} rows at a time.`);
    }

    const results: RowResult[] = [];
    const usedStudentIds = new Set<string>();
    const usedUsernames = new Set<string>();

    for (const [index, raw] of body.entries.entries()) {
      const entry = (raw ?? {}) as Partial<ParentEntry>;
      const rollNumber = String(entry.rollNumber ?? "").trim();
      const fatherName = String(entry.fatherName ?? "").trim();
      const fatherMobile = String(entry.fatherMobile ?? "").replace(/[\s-]/g, "").trim();
      const username = normalizeUsername(fatherMobile);
      const base = { row: index + 1, rollNumber };

      try {
        if (!rollNumber || !fatherName || !username) {
          throw new ApiError("Roll number, father name and father mobile are required.");
        }
        if (!/^[0-9]{10,15}$/.test(username)) {
          throw new ApiError("Father mobile must be 10–15 digits.");
        }
        if (fatherName.length > 100) throw new ApiError("Father name is too long.");

        const student = await findStudent(caller.profile, rollNumber);
        if (!student) {
          throw new ApiError(
            caller.profile.role === "tg"
              ? "Roll number not found in your assigned sections."
              : "Roll number not found.",
          );
        }
        const studentId = String(student.id);
        if (usedStudentIds.has(studentId)) {
          throw new ApiError("This student already has a parent in this upload.");
        }
        if (usedUsernames.has(username)) {
          throw new ApiError("This mobile number is repeated in the upload.");
        }
        usedStudentIds.add(studentId);
        usedUsernames.add(username);

        if (await getRow("usernames", "username", username)) {
          throw new ApiError("This mobile number is already used as a username.");
        }
        const linkedAccounts = await getRows("users", "linked_student_id", studentId);
        if (linkedAccounts.some((account) => String(account.role ?? "") === "parent")) {
          throw new ApiError("A parent is already linked to this student.");
        }

        const section = await getRow("sections", "id", String(student.section_id ?? ""));
        const preview = {
          id: studentId,
          name: String(student.name ?? ""),
          sectionId: String(student.section_id ?? ""),
          sectionName: String(section?.name ?? student.section_id ?? ""),
        };

        if (!checkOnly) {
          // Reuses the normal parent creation path: section scope, username
          // reservation, auth user, profile row and activity log.
          await createAccount(caller.profile, {
            role: "parent",
            name: fatherName,
            username,
            password: fatherMobile,
            linkedStudentId: studentId,
          });
        }
        results.push({ ...base, ok: true, student: preview, username });
      } catch (error) {
        results.push({
          ...base,
          ok: false,
          error: error instanceof Error ? error.message : "Could not add this parent.",
        });
      }
    }

    if (!checkOnly) {
      const created = results.filter((result) => result.ok).length;
      if (created > 0) {
        await logActivity({
          actorUid: caller.uid,
          actorName: caller.profile.name,
          role: caller.profile.role,
          action: "bulk parent add",
          target: `${created} parent account${created === 1 ? "" : "s"}`,
          category: "user",
          collegeId: caller.profile.collegeId,
          branchId: caller.profile.branchId,
        });
      }
    }

    return NextResponse.json({
      ok: results.every((result) => result.ok),
      checkOnly,
      results,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
