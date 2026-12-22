"use client";

import { useEffect, useSyncExternalStore } from "react";
import { socket, type SocketState } from "./socket";
import { useLive, watchDevice } from "./store";
import { statusOf } from "@/lib/status";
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

/** Freshest status + "last heard" for a logger, merging the REST row with socket pushes. */
export function useDeviceStatus(device: Pick<Device, "id" | "status" | "last_heard_at"> | undefined | null): { status: DeviceStatus; heardAt: number | null } {
  const live = useLive((s) => (device ? s.devices[device.id] : undefined));
  const restHeard = toMs(device?.last_heard_at);
  const heard = Math.max(restHeard ?? 0, live?.heardAt ?? 0) || null;
  return { status: statusOf(live?.status ?? device?.status), heardAt: heard };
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
