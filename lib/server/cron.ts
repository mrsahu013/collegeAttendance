/**
 * Developer note: Server-only business logic called by API routes.
 * File: lib/server/cron.ts
 *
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
