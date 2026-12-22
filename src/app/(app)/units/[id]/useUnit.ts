"use client";

import { useApi } from "@/lib/api";
import { useLive } from "@/lib/realtime/store";
import type { InverterModel, Unit, UnitTelemetry } from "@/lib/types";

export function useUnit(id: string) {
  return useApi<Unit>(`/api/units/${id}`);
}

export function useUnitModel(modelId: string | undefined) {
  return useApi<InverterModel>(modelId ? `/api/inverters/${modelId}` : null);
}

/** Live telemetry from the socket, with a REST snapshot until the first push arrives. */
export function useTelemetry(id: string): UnitTelemetry | undefined {
  const live = useLive((s) => s.telemetry[id]);
  const { data } = useApi<UnitTelemetry>(live ? null : `/api/units/${id}/telemetry`);
  return live ?? data;
}
