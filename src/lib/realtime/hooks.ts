"use client";

import { useEffect, useSyncExternalStore } from "react";
import { socket, type SocketState } from "./socket";
import { useLive, watchDevice, type LiveDevice } from "./store";
import { effectiveStatus, isOnlineStatus, statusOf } from "@/lib/status";
import { toMs } from "@/lib/format";
import type { Device, DeviceStatus } from "@/lib/types";

export function useSocketState(): SocketState {
  return useSyncExternalStore(
    (cb) => socket.onState(cb),
    () => socket.getState(),
    () => "idle",
  );
}

/** Poll interval for REST fallbacks: slow when the socket drives refreshes, faster without it. */
export function usePollMs(base = 60_000) {
  const s = useSocketState();
  return s === "open" ? base : Math.min(base, 30_000);
}

export function useWatchDevice(id: number | null) {
  useEffect(() => (id ? watchDevice(id) : undefined), [id]);
}

type StatusDevice = Pick<Device, "id" | "status" | "last_heard_at"> & Partial<Pick<Device, "link_state" | "poll_interval_s" | "online_grace_minutes">>;

/**
 * Pure resolver behind useDeviceStatus (usable in lists/pickers that can't call a hook per row):
 *  1. take whichever of the REST row / socket push is NEWER by the SERVER's per-logger arrival
 *     time (REST last_heard_at vs socket row last_heard_at; both are last_ingest_at),
 *  2. age it with effectiveStatus() so an online state older than the grace window (25 min)
 *     shows stale/offline between polls. Never turns not-online into online.
 */
export function resolveDeviceStatus(device: StatusDevice | undefined | null, live: LiveDevice | undefined, now: number): { status: DeviceStatus; heardAt: number | null; online: boolean } {
  const restHeard = toMs(device?.last_heard_at);
  const socketHeard = live?.heardAt ?? null;
  // a socket push only wins when it is strictly newer than what REST already knows
  const useSocket = live != null && socketHeard != null && socketHeard > (restHeard ?? 0);
  const raw = useSocket ? live.status : device?.status;
  const heard = (useSocket ? socketHeard : restHeard) ?? null;
  const status = device
    ? effectiveStatus({ status: raw, heardAt: heard, linkState: device.link_state, graceMin: device.online_grace_minutes, pollIntervalS: device.poll_interval_s }, now || Date.now())
    : statusOf(raw);
  return { status, heardAt: heard, online: isOnlineStatus(status) };
}

/** THE status of a logger, identical on every page at the same moment (see resolveDeviceStatus). */
export function useDeviceStatus(device: StatusDevice | undefined | null): { status: DeviceStatus; heardAt: number | null; online: boolean } {
  const live = useLive((s) => (device ? s.devices[device.id] : undefined));
  const now = useNow(15_000);
  return resolveDeviceStatus(device, live, now);
}

export function useNow(ms = 1000) {
  return useSyncExternalStore(
    (cb) => {
      const t = setInterval(cb, ms);
      return () => clearInterval(t);
    },
    () => Math.floor(Date.now() / ms) * ms,
    () => 0,
  );
}
