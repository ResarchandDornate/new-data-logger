import type { DeviceStatus } from "./types";

export const STATUS: Record<DeviceStatus, { label: string; dot: string; pill: string; hint: string }> = {
  live: { label: "Live", dot: "bg-green-500", pill: "border-green-200 bg-green-50 text-green-700", hint: "Data is arriving and the clock is synced" },
  recovering: { label: "Recovering", dot: "bg-blue-500", pill: "border-blue-200 bg-blue-50 text-blue-700", hint: "Replaying buffered offline data" },
  unsynced: { label: "Unsynced", dot: "bg-amber-400", pill: "border-amber-200 bg-amber-50 text-amber-700", hint: "Talking, but the device clock is wrong" },
  stale: { label: "Stale", dot: "bg-amber-500", pill: "border-amber-200 bg-amber-50 text-amber-800", hint: "Connected to MQTT but not sending data" },
  offline: { label: "Offline", dot: "bg-[#ff4d1f]", pill: "border-red-200 bg-red-50 text-red-600", hint: "Nothing received, or the broker reported a disconnect" },
};

export const STATUS_ORDER: DeviceStatus[] = ["live", "recovering", "unsynced", "stale", "offline"];

export const statusOf = (s: string | null | undefined): DeviceStatus => (s && s in STATUS ? (s as DeviceStatus) : "offline");

/** live / recovering / unsynced are ONLINE states; stale and offline are not. Same rule as the backend's is_online. */
export const isOnlineStatus = (s: DeviceStatus | string | null | undefined) => s === "live" || s === "recovering" || s === "unsynced";

/**
 * THE online grace window, in minutes, shared by every page.
 * A datalogger stays online for this long after the server last received data from it,
 * and an inverter stays online for this long at 0 W / without new readings.
 * The backend (DEVICE_ONLINE_GRACE_MINUTES) is the source of truth: when a response carries
 * `online_grace_minutes`, pass it to graceMinutes() and that value wins over this default.
 */
export const ONLINE_GRACE_MIN = 25;

/** Backend grace (online_grace_minutes) when present and sane, else the shared default. */
export function graceMinutes(fromBackend?: number | null): number {
  return typeof fromBackend === "number" && Number.isFinite(fromBackend) && fromBackend > 0 ? fromBackend : ONLINE_GRACE_MIN;
}

/**
 * Grace window for one datalogger, in ms: max(grace, 2 x its reporting interval), so a logger
 * reporting slower than every grace/2 minutes cannot flap. Mirrors the backend rule.
 */
export function deviceGraceMs(graceMin?: number | null, pollIntervalS?: number | null): number {
  const base = graceMinutes(graceMin) * 60_000;
  const poll = typeof pollIntervalS === "number" && pollIntervalS > 0 ? 2 * pollIntervalS * 1000 : 0;
  return Math.max(base, poll);
}

export interface StatusInput {
  /** status as last computed by the backend (REST row or socket push) */
  status: DeviceStatus | string | null | undefined;
  /** when the server last received data from the logger (ms), matching that status */
  heardAt: number | null;
  /** retained MQTT link claim; only used to pick "stale" vs "offline" once aged out */
  linkState?: string | null;
  graceMin?: number | null;
  pollIntervalS?: number | null;
}

/**
 * Ages a backend status client-side between polls, mirroring the backend rule exactly:
 * an online state whose last data is older than the grace window becomes "stale"
 * (link still claims online) or "offline". The client only ever ages online -> not-online;
 * it never turns a not-online status into an online one.
 */
export function effectiveStatus(input: StatusInput, now: number): DeviceStatus {
  const s = statusOf(input.status);
  if (!isOnlineStatus(s) || input.heardAt == null || !now) return s;
  if (now - input.heardAt <= deviceGraceMs(input.graceMin, input.pollIntervalS)) return s;
  return input.linkState === "online" ? "stale" : "offline";
}
