"use client";

import { create } from "zustand";
import type { Alert, FleetStats, UnitSummary, UnitTelemetry } from "@/lib/types";

/**
 * Live state fed by the WebSocket. Incoming events are buffered and applied
 * at most every FLUSH_MS, so a burst of thousands of unit reports costs a
 * single state update. Components select by unit id, so a row only
 * re-renders when ITS unit changed.
 */

const FLUSH_MS = 250;
const STATS_HISTORY = 900; // ~30 min at one point per 2 s

interface LiveState {
  summaries: Record<string, UnitSummary>;
  telemetry: Record<string, UnitTelemetry>;
  stats: FleetStats | null;
  statsHistory: [number, number][];
  newAlerts: number;
  latestAlerts: Alert[];
  ackAlerts: () => void;
}

export const useLive = create<LiveState>((set) => ({
  summaries: {},
  telemetry: {},
  stats: null,
  statsHistory: [],
  newAlerts: 0,
  latestAlerts: [],
  ackAlerts: () => set({ newAlerts: 0 }),
}));

// ------------------------------------------------------------------ batching
let pendingSummaries: Map<string, UnitSummary> | null = null;
let pendingTelemetry: Map<string, UnitTelemetry> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function scheduleFlush() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    requestAnimationFrame(flush);
  }, FLUSH_MS);
}

function flush() {
  const s = pendingSummaries;
  const t = pendingTelemetry;
  pendingSummaries = null;
  pendingTelemetry = null;
  if (!s && !t) return;
  useLive.setState((state) => ({
    summaries: s ? { ...state.summaries, ...Object.fromEntries(s) } : state.summaries,
    telemetry: t ? { ...state.telemetry, ...Object.fromEntries(t) } : state.telemetry,
  }));
}

export function pushSummaries(rows: UnitSummary[]) {
  pendingSummaries ??= new Map();
  for (const r of rows) pendingSummaries.set(r.id, r); // latest wins
  scheduleFlush();
}

export function pushTelemetry(t: UnitTelemetry) {
  pendingTelemetry ??= new Map();
  pendingTelemetry.set(t.id, t);
  scheduleFlush();
}

export function pushStats(stats: FleetStats) {
  useLive.setState((s) => {
    const hist = s.statsHistory.length >= STATS_HISTORY ? s.statsHistory.slice(-STATS_HISTORY + 1) : s.statsHistory.slice();
    hist.push([stats.ts, stats.powerW]);
    return { stats, statsHistory: hist };
  });
}

export function pushAlerts(alerts: Alert[]) {
  useLive.setState((s) => ({
    newAlerts: s.newAlerts + alerts.filter((a) => a.severity !== "info").length,
    latestAlerts: [...alerts, ...s.latestAlerts].slice(0, 50),
  }));
}
