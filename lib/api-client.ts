"use client";

/**
 * API helper — SUPABASE VERSION.
 * FIREBASE ROLLBACK NOTE: old version took the token from Firebase auth.currentUser.
 * Restore from git history and use @/lib/firebase/client to roll back.
 */
import { supabase } from "@/lib/supabase/client";

/** Read the signed-in user's Supabase access token; no header if logged out. */
async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return {} as Record<string, string>;
  return { Authorization: `Bearer ${token}` };
}

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const authHeader = await authHeaders();
  Object.entries(authHeader).forEach(([key, value]) => headers.set(key, value));

  const response = await fetch(path, { ...init, headers });
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try { body = JSON.parse(text); } catch { body = text; }
  }
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body
      ? String((body as { error: unknown }).error)
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return body as T;
}

export async function apiFetchBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const headers = new Headers(init.headers);
  const authHeader = await authHeaders();
  Object.entries(authHeader).forEach(([key, value]) => headers.set(key, value));
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return response.blob();
}
