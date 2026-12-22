"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { qs, useApi } from "@/lib/api";
import { useDeviceStatus, useNow, usePollMs } from "@/lib/realtime/hooks";
import { deriveUnitPresence, type UnitPresence } from "@/lib/unitPresence";
import type { Device, Paged, Reading, SiteSummary, UnitsResponse } from "@/lib/types";

export function useDeviceId() {
  return Number(useParams<{ id: string }>().id);
}

export function useDevice(id: number) {
  const poll = usePollMs();
  return useApi<Device>(`/devices/devices/${id}/`, { refreshInterval: poll });
}

/** Whole-plant totals: power/energy summed over inverters, the rest averaged. */
export function useSiteSummary(id: number) {
  const poll = usePollMs();
  return useApi<SiteSummary>(`/devices/devices/${id}/site-summary/`, { refreshInterval: poll });
}

export function useUnits(id: number) {
  const poll = usePollMs();
  return useApi<UnitsResponse>(`/devices/devices/${id}/units/`, { refreshInterval: poll });
}

/** Key for the last hour of readings of every inverter on a logger (also invalidated by the socket). */
export const recentReadingsKey = (id: number) => `/devices/readings/${qs({ device: id, range: "1h", page_size: 500 })}`;

/**
 * Display state per inverter (unit_id -> presence), applying the shared grace rule
 * (online_grace_minutes from units/, default 25): an inverter sending 0 W stays Online
 * until it has been at 0 W for the whole grace window.
 * One request covers all inverters of the logger; re-evaluated every minute.
 */
export function useUnitPresence(id: number) {
  const poll = usePollMs();
  const { data: units } = useUnits(id);
  const { data: device } = useDevice(id);
  const { data: recent } = useApi<Paged<Reading>>(recentReadingsKey(id), { refreshInterval: poll });
  const { status, heardAt } = useDeviceStatus(device);
  const tick = useNow(60_000);

  return useMemo(() => {
    const map = new Map<number, UnitPresence>();
    if (!units) return map;
    const now = tick || Date.now();
    const byUnit = new Map<number, Reading[]>();
    for (const r of recent?.results ?? []) {
      const list = byUnit.get(r.inverter_id) ?? [];
      list.push(r);
      byUnit.set(r.inverter_id, list);
    }
    for (const u of units.units) map.set(u.unit_id, deriveUnitPresence(u, byUnit.get(u.unit_id) ?? [], now, heardAt, status === "unsynced", units.online_grace_minutes ?? device?.online_grace_minutes));
    return map;
  }, [units, recent, status, heardAt, tick, device?.online_grace_minutes]);
}
