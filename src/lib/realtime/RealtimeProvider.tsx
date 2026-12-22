"use client";

import { useEffect } from "react";
import { getRealtime } from "./client";
import { pushAlerts, pushStats, pushSummaries, pushTelemetry } from "./store";
import type { Alert, FleetStats, UnitSummary, UnitTelemetry } from "@/lib/types";

/** Opens the shared socket once and routes channels into the live store. */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const rt = getRealtime();
    rt.start();
    const offs = [
      rt.on<UnitSummary[]>("unit-summary", pushSummaries),
      rt.on<UnitTelemetry>("unit", pushTelemetry),
      rt.on<FleetStats>("stats", pushStats),
      rt.on<Alert[]>("alerts", pushAlerts),
      // fleet stats + alert feed are tiny and drive the shell, keep them always on
      rt.subscribe(["stats", "alerts"]),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  return <>{children}</>;
}
