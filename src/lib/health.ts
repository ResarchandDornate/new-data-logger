"use client";

import useSWR from "swr";
import { api, ApiError } from "./api";
import { useAuth } from "./auth";
import { tokens } from "./auth-tokens";
import type { HealthDevice, HealthResponse } from "./types";

/**
 * Connection health (GET devices/health/): is the server receiving data, and if not,
 * is it the server or the site? Drives the pop-ups (components/layout/HealthNotifier)
 * and the Settings "System health" card.
 */

/**
 * Network poll of the health endpoint. Kept well above the backend's 2 s per-user cache
 * (DEVICE_HEALTH_CACHE_SECONDS) and the pop-up clock: every open tab sends this request.
 */
export const HEALTH_POLL_MS = 12_000;
/** Pop-up re-show clock (HealthNotifier): re-pops from the cached result, sends nothing. */
export const HEALTH_REPOP_MS = 3000;
/**
 * After a failed poll (no response / 5xx), re-check this soon instead of waiting a full
 * HEALTH_POLL_MS, so a real outage is confirmed in seconds while a one-off blip costs one
 * extra request. Only while failing; a good answer returns to HEALTH_POLL_MS.
 */
export const HEALTH_RETRY_MS = 3000;
/** Consecutive failed polls before "Server connection lost" is shown (one blip is not an outage). */
export const HEALTH_FAIL_STREAK = 3;
/** Endpoint missing (backend not deployed yet) or throttled: check rarely and stay silent. */
export const HEALTH_SLOW_POLL_MS = 60_000;
const HEALTH_TIMEOUT_MS = 10_000;
const HEALTH_PATH = "/devices/health/";
/** Own SWR key (not the bare path): the cached value is a HealthResult, not the raw body. */
export const HEALTH_KEY = "health:" + HEALTH_PATH;

/**
 * The fetcher never throws. SWR stops its refreshInterval while the cached value is an
 * error (it only retries with backoff), which would freeze the "server down" detection
 * at its first failure and delay noticing recovery, so failures are values too.
 *  status 0 = no response (network / timeout), -1 = 2xx with an unusable body.
 */
export type HealthResult = { ok: true; data: HealthResponse; at: number } | { ok: false; status: number; message: string; at: number };

async function fetchHealth(): Promise<HealthResult> {
  try {
    const data = await api<HealthResponse>(HEALTH_PATH, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (!data || typeof data !== "object" || !Array.isArray(data.devices) || !data.pipeline) return { ok: false, status: -1, message: "Unexpected health response", at: Date.now() };
    return { ok: true, data, at: Date.now() };
  } catch (e) {
    return { ok: false, status: e instanceof ApiError ? e.status : 0, message: (e as Error).message, at: Date.now() };
  }
}

/**
 * The SERVER is the problem: no response at all, or a 5xx (Django down behind the proxy,
 * Cloudflare 502/521/522/524). Not 401: api() already refreshes the token or ends the
 * session. 403/404/429 are not "down" either: the server answered.
 */
export const isBackendDown = (r: HealthResult | undefined) => !!r && !r.ok && (r.status === 0 || r.status >= 500);

/** Module-level so its identity is stable (SWR restarts the poll timer when it changes). */
const pollInterval = (r: HealthResult | undefined) =>
  r && !r.ok && (r.status === 404 || r.status === 429 || r.status === 403) ? HEALTH_SLOW_POLL_MS : isBackendDown(r) ? HEALTH_RETRY_MS : HEALTH_POLL_MS;

/**
 * Polls the health endpoint. Mount ONCE per tab (HealthNotifier does): SWR never overlaps
 * a poll with the one still in flight, sends nothing while the tab is hidden or the user
 * is signed out, and catches up when the tab is focused again. Other readers use
 * useHealthSnapshot(), which shares the cache without starting a second poll.
 */
export function useSystemHealth() {
  const signedIn = useAuth((s) => s.status === "authenticated");
  return useSWR<HealthResult>(signedIn && tokens.access ? HEALTH_KEY : null, fetchHealth, {
    refreshInterval: pollInterval,
    shouldRetryOnError: false,
    keepPreviousData: true,
  });
}

/** Latest health result from the shared cache; never fetches by itself. */
export function useHealthSnapshot() {
  return useSWR<HealthResult>(HEALTH_KEY, null, { revalidateOnFocus: false, revalidateOnReconnect: false });
}

export const isHealthIssue = (d: HealthDevice | undefined | null) => !!d && (d.status === "issue" || (!!d.code && d.code !== "ok"));

/** PCS loggers link to their PCS page; everything else to the logger overview. */
export const healthDeviceHref = (d: Pick<HealthDevice, "id" | "kind" | "code">) => (d.kind === "pcs" || d.code === "pcs_unreachable" ? `/dataloggers/${d.id}/pcs` : `/dataloggers/${d.id}`);

export const healthDeviceLabel = (d: Pick<HealthDevice, "id" | "name" | "serial_number">) => d.name || d.serial_number || `Logger ${d.id}`;
