"use client";


/**
 * Developer note: Shared project module.
 * File: lib/api-client.ts
 */
/**
 * API helper used by all client pages.
 * Adds the Firebase ID token as Authorization header, parses JSON,
 * and throws a readable Error when the server returns a failure.
 */
import { auth } from "@/lib/firebase/client";

/** Read the signed-in user's ID token; returns no header if logged out. */
async function authHeaders() {
  const user = auth.currentUser;
  // No user -> let the server reject with its own 401/403 message.
  if (!user) return {} as Record<string, string>;
  // Fresh token on every call so expired sessions do not break writes.
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

/**
 * Generic JSON API call.
 * @param path relative API path, e.g. "/api/attendance"
 * @param init standard fetch options (method, body, ...)
 */
export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  // All API bodies are JSON.
  headers.set("Content-Type", "application/json");
  // Attach the auth token (if any).
  const authHeader = await authHeaders();
  Object.entries(authHeader).forEach(([key, value]) => headers.set(key, value));

  const response = await fetch(path, { ...init, headers });

  // Read as text first so we can handle both JSON and plain-text responses.
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      // Non-JSON body (e.g. plain error string) -> keep as text.
      body = text;
    }
  }

  // Non-2xx -> surface the server's `error` field to the UI as a toast.
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  return body as T;
}

/** Same as apiFetch but returns a Blob (used for report downloads). */
export async function apiFetchBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const headers = new Headers(init.headers);
  const authHeader = await authHeaders();
  Object.entries(authHeader).forEach(([key, value]) => headers.set(key, value));
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}).`);
  }
  return response.blob();
}
