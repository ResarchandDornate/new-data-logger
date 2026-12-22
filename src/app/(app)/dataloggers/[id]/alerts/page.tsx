"use client";

import { useMemo } from "react";
import { Badge, Card, CardHeader, ErrorBanner } from "@/components/ui/primitives";
import { FaultsTable } from "@/components/alerts/FaultsTable";
import { useApi } from "@/lib/api";
import { usePollMs } from "@/lib/realtime/hooks";
import type { Faults } from "@/lib/types";
import { useDeviceId, useSiteSummary, useUnits } from "../data";

export default function DeviceAlertsTab() {
  const id = useDeviceId();
  const poll = usePollMs();
  const { data: site } = useSiteSummary(id);
  const { data: units } = useUnits(id);
  // faults/ is fleet-wide; keep only this logger's events
  const { data, error, isLoading, mutate } = useApi<Faults>("/devices/devices/faults/?limit=2000", { refreshInterval: poll });
  const history = useMemo(() => data?.history.filter((f) => f.device_id === id), [data, id]);
  const unitName = (n: number) => units?.units.find((u) => u.unit_id === n)?.name ?? `Inverter ${n}`;

  return (
    <div className="space-y-4">
      <h2 className="text-[15px] font-semibold">Alerts</h2>
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Active Faults" actions={<Badge tone={site?.active_faults.length ? "red" : "green"}>{site?.active_faults.length ?? 0}</Badge>} />
          <ul className="px-4 pb-4">
            {site?.active_faults.length === 0 && <li className="py-3 text-muted">No active faults.</li>}
            {site?.active_faults.map((f, i) => (
              <li key={i} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
                <span className="size-2 rounded-full bg-red-500" />
                <span className="flex-1 font-medium">{f.fault}</span>
                <span className="text-[12px] text-muted">{unitName(f.unit_id)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Active Alarms" actions={<Badge tone={site?.active_alarms.length ? "amber" : "green"}>{site?.active_alarms.length ?? 0}</Badge>} />
          <ul className="px-4 pb-4">
            {site?.active_alarms.length === 0 && <li className="py-3 text-muted">No active alarms.</li>}
            {site?.active_alarms.map((a, i) => (
              <li key={i} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
                <span className="size-2 rounded-full bg-amber-400" />
                <span className="flex-1 font-medium">{a.alarm}</span>
                <span className="text-[12px] text-muted">{unitName(a.unit_id)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div>
        <h3 className="mb-2 text-[14px] font-semibold">Fault History</h3>
        <FaultsTable rows={history} showDevice={false} loading={isLoading} />
        {data?.history_truncated && <p className="mt-2 text-[12px] text-muted">Showing this logger&apos;s events within the latest 2,000 fleet fault records.</p>}
      </div>
    </div>
  );
}
