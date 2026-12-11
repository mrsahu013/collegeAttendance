/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/cron.ts
 *
 * FIREBASE ROLLBACK NOTE: this module is backend-agnostic (it only checks the
 * CRON_SECRET header) and needs no changes when rolling back to Firebase.
 */

import { ApiError } from "./auth";

/** Vercel cron calls use `Authorization: Bearer $CRON_SECRET`. */
export function assertCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new ApiError("Cron is not configured.", 503);
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    throw new ApiError("Unauthorized cron request.", 401);
  }
}
