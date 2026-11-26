// lib/apiClient.js
"use client";
import { auth } from "./firebase";

export async function apiFetch(path, { method = "POST", body } = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("You are not signed in.");

  const token = await user.getIdToken();
  const res = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let data = {};
  try {
    data = await res.json();
  } catch {
    // ignore non-JSON error pages
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}
