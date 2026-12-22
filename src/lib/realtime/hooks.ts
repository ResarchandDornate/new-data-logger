"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { getRealtime, type ConnectionState } from "./client";
import { useLive } from "./store";
import type { UnitSummary } from "@/lib/types";

export function useConnectionState(): ConnectionState {
  return useSyncExternalStore(
    (cb) => getRealtime().onStateChange(cb),
    () => getRealtime().getState(),
    () => "idle",
  );
}

/** Keep the server pushing these topics while the component is mounted. */
export function useSubscription(topics: string[]) {
  const key = topics.join("|");
  useEffect(() => {
    if (!key) return;
    return getRealtime().subscribe(key.split("|"));
  }, [key]);
}

/** Subscribe to live rows for exactly the units on screen. */
export function useLiveUnits(ids: string[]) {
  const topics = useMemo(() => ids.map((id) => `unit-summary:${id}`), [ids]);
  useSubscription(topics);
}

/** Live summary for one unit, falling back to the REST snapshot. */
export function useUnitLive(id: string, fallback?: UnitSummary): UnitSummary | undefined {
  const live = useLive((s) => s.summaries[id]);
  if (!live) return fallback;
  if (fallback && fallback.lastSeen > live.lastSeen) return fallback;
  return live;
}

/** Listen to a raw channel with a stable handler. */
export function useChannel<T>(channel: string, handler: (data: T) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => getRealtime().on<T>(channel, (d) => ref.current(d)), [channel]);
}

/** Re-render every `ms` so relative times ("12s ago") stay fresh. */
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
