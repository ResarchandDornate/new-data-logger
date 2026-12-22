"use client";

import { create } from "zustand";
import { mutate } from "swr";
import type { LivePayload } from "@/lib/types";
import { toMs } from "@/lib/format";

/**
 * The socket pushes one reading per logger (NOT a site total). So we:
 *  1. keep each logger's latest status/timestamp for instant status dots, and
 *  2. treat every push as "something changed" and re-fetch the rollup endpoints
 *     (overview, fleet-summary, site-summary, units), throttled so 1,000 loggers
 *     reporting every 30 s don't turn into 1,000 requests.
 */

export interface LiveDevice extends LivePayload {
  /**
   * when the SERVER last received data from this logger (row.last_heard_at = last_ingest_at).
   * The push is fleet-wide (any logger's batch re-sends every row), so the browser's receipt
   * time says nothing about THIS logger; it is used only when an old backend omits the field.
   */
  heardAt: number | null;
}

interface LiveState {
  devices: Record<number, LiveDevice>;
  updates: number;
  /** when this browser last received a real_time_update push */
  lastPushAt: number | null;
}

export const useLive = create<LiveState>(() => ({ devices: {}, updates: 0, lastPushAt: null }));

const FLUSH_MS = 300;
let pending: Map<number, LiveDevice> | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

export function pushLive(rows: LivePayload[], kind: "latest_data" | "real_time_update") {
  const now = Date.now();
  pending ??= new Map();
  const prev = useLive.getState().devices;
  for (const r of rows) {
    if (r?.device_id == null) continue;
    const before = pending.get(r.device_id)?.heardAt ?? prev[r.device_id]?.heardAt ?? null;
    let heardAt: number | null;
    if ("last_heard_at" in r) heardAt = toMs(r.last_heard_at) ?? before; // server time, per logger
    else heardAt = kind === "real_time_update" ? now : before; // legacy backend without the field
    pending.set(r.device_id, { ...r, heardAt });
  }
  if (!flushTimer)
    flushTimer = setTimeout(() => {
      flushTimer = null;
      const batch = pending;
      pending = null;
      if (!batch) return;
      useLive.setState((s) => ({ devices: { ...s.devices, ...Object.fromEntries(batch) }, updates: s.updates + batch.size }));
    }, FLUSH_MS);

  if (kind === "real_time_update") {
    useLive.setState({ lastPushAt: now });
    invalidate(rows.map((r) => r.device_id));
  }
}

export function clearLive() {
  pending = null;
  useLive.setState({ devices: {}, updates: 0, lastPushAt: null });
}

// ------------------------------------------------------------------ throttled re-fetch
const FLEET_MS = 15_000;
const DEVICE_MS = 8_000;
const watched = new Map<number, number>(); // device id -> refcount
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const lastRun = new Map<string, number>();

/** Trailing-edge throttle: runs at most once per `ms`, never drops the last call. */
function throttle(key: string, ms: number, fn: () => void) {
  if (timers.has(key)) return;
  const wait = Math.max(0, (lastRun.get(key) ?? 0) + ms - Date.now());
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      lastRun.set(key, Date.now());
      fn();
    }, wait),
  );
}

const isKey = (k: unknown): k is string => typeof k === "string";

function invalidate(ids: number[]) {
  throttle("fleet", FLEET_MS, () =>
    mutate((k) => isKey(k) && (k.startsWith("/devices/devices/overview/") || k.startsWith("/devices/devices/fleet-summary/") || k.startsWith("/devices/devices/faults/"))),
  );
  for (const id of ids) {
    if (!watched.has(id)) continue;
    throttle(`dev:${id}`, DEVICE_MS, () => {
      const p = `/devices/devices/${id}/`;
      const recent = `/devices/readings/?device=${id}&range=1h`; // inverter presence rule (shared grace window)
      mutate((k) => isKey(k) && (k === p || k.startsWith(`${p}site-summary/`) || k.startsWith(`${p}units/`) || k.startsWith(`${p}status/`) || k.startsWith(recent)));
    });
  }
}

/** Detail screens call this so pushes for their logger refresh its cards quickly. */
export function watchDevice(id: number) {
  watched.set(id, (watched.get(id) ?? 0) + 1);
  return () => {
    const n = (watched.get(id) ?? 1) - 1;
    if (n <= 0) watched.delete(id);
    else watched.set(id, n);
  };
}
