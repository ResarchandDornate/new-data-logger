"use client";

import useSWR from "swr";
import { api, qs, useApi } from "@/lib/api";
import type { Device, PcsCommandLog, PcsFaultsResponse, PcsFleetRow, PcsResponse } from "@/lib/types";

// PCS data is READ-ONLY: every call here is a GET. Nothing in the portal publishes to MQTT.
//
// None of these keys match the socket's invalidation prefixes (lib/realtime/store.ts), so a
// burst of real_time_update pushes does not refetch PCS data; the intervals below are the only
// refresh. Live values every 15 s, histories (faults, commands, long-range series) every 60 s
// or on demand.
export const PCS_LIVE_MS = 15_000;
export const PCS_HISTORY_MS = 60_000;

/** Every PCS unit on the user's (non-hidden) loggers, one row per (logger, pcs_id). */
export function usePcsFleet() {
  return useApi<{ results: PcsFleetRow[] }>("/devices/devices/pcs_fleet/", { refreshInterval: PCS_LIVE_MS });
}

/**
 * Units of one logger with each unit's latest reading and retained status/info messages.
 * Asks for a one-row page so this live call never drags the series along.
 */
export function usePcsUnits(id: number | null) {
  return useApi<PcsResponse>(id ? `/devices/devices/${id}/pcs/${qs({ range: "24h", page_size: 1 })}` : null, { refreshInterval: PCS_LIVE_MS });
}

export type PcsRange = "24h" | "3d" | "7d" | "30d";
/** Server-side thinning (one reading per slot) keeps every chart near 700 points. */
const RANGE_QUERY: Record<PcsRange, { interval: number; page_size: number }> = {
  "24h": { interval: 2, page_size: 1000 },
  "3d": { interval: 5, page_size: 1000 },
  "7d": { interval: 15, page_size: 1000 },
  "30d": { interval: 60, page_size: 1000 },
};

/**
 * Trend series for one unit. Only the 24 h view refreshes (every 60 s): a 7 or 30 day range
 * reads a lot of rows on the database and a few fresh minutes do not change it visibly.
 */
export function usePcsSeries(id: number, pcsId: number | null, range: PcsRange) {
  return useApi<PcsResponse>(pcsId == null ? null : `/devices/devices/${id}/pcs/${qs({ range, pcs_id: pcsId, ...RANGE_QUERY[range] })}`, {
    refreshInterval: range === "24h" ? PCS_HISTORY_MS : 0,
  });
}

export function usePcsFaults(id: number, pcsId: number | null, limit = 200) {
  return useApi<PcsFaultsResponse>(pcsId == null ? null : `/devices/devices/${id}/pcs/faults/${qs({ pcs_id: pcsId, limit })}`, { refreshInterval: PCS_HISTORY_MS });
}

export function usePcsCommands(id: number, pcsId: number | null, limit = 100) {
  return useApi<{ results: PcsCommandLog[] }>(pcsId == null ? null : `/devices/devices/${id}/pcs/commands/${qs({ pcs_id: pcsId, limit })}`, { refreshInterval: PCS_HISTORY_MS });
}

/**
 * Fleet helpers: the fleet row has no MQTT link fields (needed for the Last Will rule) and,
 * on current backends, no pcs_error. One SWR entry fetches the few PCS loggers' rows in
 * parallel instead of one hook per table row; the same paths are what useDevice() / the PCS
 * tab request, so the browser cache is shared.
 */
function useMany<T>(tag: string, paths: string[], refreshInterval: number) {
  const key = paths.length ? [tag, ...paths] : null;
  return useSWR<Map<string, T>>(
    key,
    async () => {
      const out = new Map<string, T>();
      const settled = await Promise.allSettled(paths.map((p) => api<T>(p)));
      settled.forEach((r, i) => r.status === "fulfilled" && out.set(paths[i], r.value));
      return out;
    },
    { refreshInterval, revalidateOnFocus: false, keepPreviousData: true },
  );
}

export const devicePath = (id: number) => `/devices/devices/${id}/`;
export const pcsUnitsPath = (id: number) => `/devices/devices/${id}/pcs/${qs({ range: "24h", page_size: 1 })}`;

export function useFleetDevices(ids: number[]) {
  return useMany<Device>("pcs-fleet-devices", ids.map(devicePath), PCS_HISTORY_MS);
}

export function useFleetUnitDetails(ids: number[]) {
  return useMany<PcsResponse>("pcs-fleet-units", ids.map(pcsUnitsPath), PCS_HISTORY_MS);
}
