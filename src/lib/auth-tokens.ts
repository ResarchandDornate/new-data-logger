"use client";

import { API_BASE } from "./env";

const ACCESS = "hw_access";
const REFRESH = "hw_refresh";

const read = (k: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(k));

export const tokens = {
  get access() {
    return read(ACCESS);
  },
  get refresh() {
    return read(REFRESH);
  },
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS, access);
    localStorage.setItem(REFRESH, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

let inflight: Promise<boolean> | null = null;

/**
 * Exchange the refresh token for a new pair. Single-flight: when ten requests
 * get a 401 at the same moment, only one refresh call is made. The backend
 * ROTATES the refresh token and blacklists the old one, so a second parallel
 * refresh with the old token would fail and log the user out.
 */
export function refreshTokens(): Promise<boolean> {
  if (inflight) return inflight;
  inflight = (async () => {
    const refresh = tokens.refresh;
    if (!refresh) return false;
    try {
      const res = await fetch(`${API_BASE}/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) return false;
      const j = (await res.json()) as { access: string; refresh?: string };
      tokens.set(j.access, j.refresh ?? refresh);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    setTimeout(() => (inflight = null), 0);
  });
  return inflight;
}

let onExpired: () => void = () => {};
export const setAuthExpiredHandler = (fn: () => void) => (onExpired = fn);
export const authExpired = () => onExpired();
