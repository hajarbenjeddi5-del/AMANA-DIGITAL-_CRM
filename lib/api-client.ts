"use client";

export async function apiFetch(input: string, init: RequestInit = {}) {
  const path = input.startsWith("/") ? input : `/${input}`;
  return fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { accept: "application/json", ...init.headers },
  });
}

export async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(input, init);
  } catch {
    throw new Error("The server could not be reached. Please refresh and try again.");
  }
  const result = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const message = (result as { error?: string } | null)?.error;
    throw new Error(message ?? `Request failed (${response.status}).`);
  }
  return result as T;
}
