"use client";

import useSWR, { type SWRConfiguration } from "swr";
import { API_BASE } from "./env";
import { authExpired, refreshTokens, tokens } from "./auth-tokens";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
  }
  /** DRF field errors: {"field": ["msg"]} */
  get fields(): Record<string, string> {
    const out: Record<string, string> = {};
    if (this.body && typeof this.body === "object") {
      for (const [k, v] of Object.entries(this.body as Record<string, unknown>)) if (Array.isArray(v) && typeof v[0] === "string") out[k] = v[0];
    }
    return out;
  }
}

function errorMessage(body: unknown, res: Response): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    for (const k of ["detail", "error", "message"]) if (typeof b[k] === "string") return b[k] as string;
    const first = Object.entries(b).find(([, v]) => Array.isArray(v) && typeof v[0] === "string");
    if (first) return `${first[0].replace(/_/g, " ")}: ${(first[1] as string[])[0]}`;
  }
  return res.statusText || `Request failed (${res.status})`;
}

/**
 * Fetch from the Hopewind API. `path` starts with "/" and MUST end with "/" before the
 * query string (Django requires the trailing slash). Retries once after a token refresh.
 */
export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (!(init.body instanceof FormData)) headers["Content-Type"] ??= "application/json";
  const access = tokens.access;
  if (access) headers.Authorization = `Bearer ${access}`;

  let res: Response;
  try {
    res = await fetch(API_BASE + path, { ...init, headers });
  } catch {
    throw new ApiError("Cannot reach the Hopewind server", 0);
  }

  if (res.status === 401 && access) {
    if (retry && (await refreshTokens())) return api<T>(path, init, false);
    authExpired();
  }

  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(errorMessage(body, res), res.status, body);
  return body as T;
}

export const apiPost = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body ?? {}) });
export const apiPatch = <T>(path: string, body: unknown) => api<T>(path, { method: "PATCH", body: JSON.stringify(body) });

/** SWR wrapper keyed by API path. Pass null to skip. */
export function useApi<T>(path: string | null, config?: SWRConfiguration<T>) {
  return useSWR<T>(path, (p: string) => api<T>(p), {
    keepPreviousData: true,
    revalidateOnFocus: false,
    shouldRetryOnError: (err) => !(err instanceof ApiError) || err.status >= 500 || err.status === 0,
    errorRetryCount: 3,
    ...config,
  });
}

export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** Auth endpoints wrap payloads: {success, status, message, data}. */
export interface Envelope<T> {
  success: boolean;
  status: number;
  message: string;
  data: T;
}

/** Fetch every page of a DRF list (follows `next`). Use only for small lists. */
export async function fetchAllPages<T>(path: string, max = 20): Promise<T[]> {
  const out: T[] = [];
  let next: string | null = path;
  for (let i = 0; next && i < max; i++) {
    const page: { results: T[]; next: string | null } = await api(next);
    out.push(...page.results);
    next = page.next ? page.next.replace(/^https?:\/\/[^/]+\/api/, "") : null;
  }
  return out;
}
