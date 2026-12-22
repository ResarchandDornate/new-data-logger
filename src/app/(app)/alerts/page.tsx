"use client";

import { useState } from "react";
import { Badge, ErrorBanner, PageHeader, Segmented } from "@/components/ui/primitives";
import { FaultsTable } from "@/components/alerts/FaultsTable";
import { useApi } from "@/lib/api";
import { usePollMs } from "@/lib/realtime/hooks";
import type { Faults } from "@/lib/types";

type View = "active" | "history";
const LIMITS = [300, 1000, 2000];

export default function AlertsPage() {
  const poll = usePollMs();
  const [view, setView] = useState<View>("active");
  const [limit, setLimit] = useState(300);
  const { data, error, isLoading, mutate } = useApi<Faults>(`/devices/devices/faults/?limit=${limit}`, { refreshInterval: poll });

  return (
    <div>
      <PageHeader
        title="Alerts List"
        actions={
          view === "history" && (
            <label className="flex items-center gap-2 text-[12px] text-muted">
              Load latest
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="h-8 rounded-md border border-line bg-surface px-2 text-[12.5px] text-ink">
                {LIMITS.map((l) => (
                  <option key={l} value={l}>
                    {l.toLocaleString("en-IN")}
                  </option>
                ))}
              </select>
              events
            </label>
          )
        }
      >
        <div className="mt-2">
          <Segmented<View>
            value={view}
            onChange={setView}
            options={[
              { value: "active", label: <>Active faults {data && <Badge tone={data.live.length ? "red" : "green"}>{data.live.length}</Badge>}</> },
              { value: "history", label: <>History {data && <Badge>{data.history.length.toLocaleString("en-IN")}</Badge>}</> },
            ]}
          />
        </div>
      </PageHeader>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      {view === "active" ? <FaultsTable rows={data?.live} loading={isLoading} live /> : <FaultsTable rows={data?.history} loading={isLoading} />}
      {view === "history" && data?.history_truncated && (
        <p className="mt-2 text-[12px] text-muted">Older events exist. Load more above (max 2,000), or export readings for long-range analysis.</p>
      )}
      <p className="mt-3 text-[12px] text-faint">Night-time zero-generation faults are hidden by the backend.</p>
    </div>
  );
}
