"use client";

import { useParams } from "next/navigation";
import { useApi } from "@/lib/api";
import { usePollMs } from "@/lib/realtime/hooks";
import type { Device, SiteSummary, UnitsResponse } from "@/lib/types";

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
