"use client";

import { useMemo, useState } from "react";
import { Card, CardHeader, Segmented, Skeleton } from "@/components/ui/primitives";
import { EChart } from "./EChart";
import { energyBarOption, powerAreaOption } from "./options";
import { qs, useApi } from "@/lib/api";
import { fmtEnergy, fmtMonth, fmtPower, fmtShortDate, toMs } from "@/lib/format";
import type { EnergySummary, Generation } from "@/lib/types";

type Range = "24h" | "3d" | "7d" | "30d";

/** The "24 h" view shows the solar day: from 05:30 today (or yesterday, before 05:30). */
const DAY_START_HOUR = 5;
const DAY_START_MIN = 30;
function solarDayStart(now = Date.now()) {
  const d = new Date(now);
  d.setHours(DAY_START_HOUR, DAY_START_MIN, 0, 0);
  if (now < d.getTime()) d.setDate(d.getDate() - 1);
  return d.getTime();
}

/**
 * generation/: range ≤ 3d -> "minute" bucket (power curve), > 3d -> "day" bucket (energy bars).
 * Works for the whole fleet, one logger (device) or one inverter (device + inverter_id).
 */
export function GenerationCard({ device, inverterId, title = "Generation", poll = 60_000 }: { device?: number; inverterId?: number; title?: string; poll?: number }) {
  const [range, setRange] = useState<Range>("24h");
  const { data, isLoading, error } = useApi<Generation>(
    `/devices/devices/generation/${qs({ range, device, inverter_id: inverterId, interval: range === "24h" || range === "3d" ? 15 : undefined })}`,
    { refreshInterval: poll },
  );

  const { option, stats, idle } = useMemo(() => {
    const pts = data?.points ?? [];
    if (data?.bucket === "day") {
      const rows = pts.map((p) => ({ time: p.time, kwh: p.energy_kwh ?? null }));
      const total = rows.reduce((s, r) => s + (r.kwh ?? 0), 0);
      return { idle: false, option: energyBarOption(rows, fmtShortDate, "#f2603f"), stats: [`Total: ${fmtEnergy(total)}`, `Daily average: ${fmtEnergy(rows.length ? total / rows.length : 0)}`] };
    }
    // generation/ only takes a rolling range; 24h always contains the latest 05:30, so trim to it
    const from = range === "24h" ? solarDayStart() : undefined;
    const series = pts
      .map((p) => [toMs(p.time) ?? 0, p.power_w ?? null] as [number, number | null])
      .filter(([t]) => from == null || t >= from);
    let max: [number, number] | null = null;
    let sum = 0;
    let n = 0;
    for (const [t, w] of series) {
      if (w == null) continue;
      if (!max || w > max[1]) max = [t, w];
      if (w > 0) (sum += w), n++;
    }
    return {
      // every point is 0 W / not reported (e.g. 1 h window at night)
      idle: pts.length > 0 && n === 0,
      option: powerAreaOption(series, "#f97316", range !== "24h", from),
      stats: [`Maximum: ${max ? `${fmtPower(max[1])} at ${new Date(max[0]).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "—"}`, `Average: ${fmtPower(n ? sum / n : null)}`],
    };
  }, [data, range]);

  return (
    <Card>
      <CardHeader
        title={data?.bucket === "day" ? `${title}: energy per day` : `${title}: power`}
        actions={
          <Segmented<Range>
            value={range}
            onChange={setRange}
            options={[
              { value: "24h", label: "24 h" },
              { value: "3d", label: "3 d" },
              { value: "7d", label: "7 d" },
              { value: "30d", label: "30 d" },
            ]}
          />
        }
      />
      {error ? (
        <div className="grid h-[280px] place-items-center text-muted">{error.message}</div>
      ) : isLoading && !data ? (
        <div className="px-4 pb-4"><Skeleton className="h-[264px] w-full" /></div>
      ) : data && !data.points.length ? (
        <div className="grid h-[280px] place-items-center text-muted">No data in this window</div>
      ) : idle ? (
        <div className="grid h-[280px] place-items-center text-muted">No generation in this window</div>
      ) : (
        <EChart option={option} height={280} className="px-2" notMerge />
      )}
      <div className="flex flex-wrap gap-2 px-4 pb-4">
        {stats.map((s) => (
          <span key={s} className="rounded bg-brand-50 px-2 py-1 text-[11.5px] font-medium text-brand-700">
            {s}
          </span>
        ))}
      </div>
    </Card>
  );
}

type Period = "day" | "month" | "year";

/** energy_summary/: day = last 30 days, month = last 12 months, year = last 6 years. */
export function EnergySummaryCard({ device, inverterId, poll = 5 * 60_000 }: { device?: number; inverterId?: number; poll?: number }) {
  const [period, setPeriod] = useState<Period>("day");
  const { data, isLoading, error } = useApi<EnergySummary>(`/devices/devices/energy_summary/${qs({ period, device, inverter_id: inverterId })}`, { refreshInterval: poll });
  const option = useMemo(() => {
    const rows = (data?.points ?? []).map((p) => ({ time: p.time, kwh: p.energy_kwh }));
    const label = period === "day" ? fmtShortDate : period === "month" ? fmtMonth : (ms: number) => String(new Date(ms).getFullYear());
    return energyBarOption(rows, label);
  }, [data, period]);
  const windowTotal = data?.points.reduce((s, p) => s + (p.energy_kwh ?? 0), 0);

  return (
    <Card>
      <CardHeader
        title="Energy"
        actions={
          <>
            <span className="tnum hidden text-[12px] text-muted sm:inline">
              {period === "day" ? "30 days" : period === "month" ? "12 months" : "6 years"}: <b className="text-ink">{fmtEnergy(windowTotal)}</b>
            </span>
            <Segmented<Period>
              value={period}
              onChange={setPeriod}
              options={[
                { value: "day", label: "Day" },
                { value: "month", label: "Month" },
                { value: "year", label: "Year" },
              ]}
            />
          </>
        }
      />
      {error ? (
        <div className="grid h-[280px] place-items-center text-muted">{error.message}</div>
      ) : isLoading && !data ? (
        <div className="px-4 pb-4"><Skeleton className="h-[264px] w-full" /></div>
      ) : (
        <EChart option={option} height={280} className="px-2 pb-2" notMerge />
      )}
    </Card>
  );
}
