"use client";

import { useMemo } from "react";
import Link from "next/link";
import { BatteryCharging, Factory, Gauge, Leaf, Router, Siren, Sprout, Sun, Thermometer, Wifi, WifiOff, Zap } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { Card, CardHeader, ErrorBanner, Skeleton } from "@/components/ui/primitives";
import { EChart, AXIS, TOOLTIP } from "@/components/charts/EChart";
import { EnergySummaryCard, GenerationCard } from "@/components/charts/cards";
import { useApi } from "@/lib/api";
import { usePollMs } from "@/lib/realtime/hooks";
import { STATUS, STATUS_ORDER } from "@/lib/status";
import { energyParts, fmtCompact, fmtEnergy, fmtNum, fmtShortDate, powerParts } from "@/lib/format";
import type { Comparison, Overview } from "@/lib/types";

const Unit = ({ children }: { children: React.ReactNode }) => <span className="text-[13px] font-medium text-muted">{children}</span>;

export default function DashboardPage() {
  const poll = usePollMs();
  const { data: ov, error, mutate } = useApi<Overview>("/devices/devices/overview/", { refreshInterval: poll });
  const loading = !ov;
  const [pv, pu] = powerParts(ov?.live_power_w);
  const [tv, tu] = energyParts(ov?.today_energy_kwh);
  const [lv, lu] = energyParts(ov?.lifetime_energy_kwh);
  const [cv, cu] = powerParts(ov?.total_capacity_w || null);

  return (
    <div className="space-y-6">
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <section>
        <div className="mb-3 flex items-baseline gap-2">
          <h1 className="text-[17px] font-semibold">Overall Statistics</h1>
          {ov && <span className="text-[12px] text-muted">as of {new Date(ov.generated_at).toLocaleTimeString()}</span>}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard loading={loading} value={fmtCompact(ov?.devices_total)} label="Dataloggers" icon={Router} color={TILE.pink} href="/dataloggers" />
          <StatCard loading={loading} value={fmtCompact(ov?.devices_online)} label="Online" icon={Wifi} color={TILE.green} href="/dataloggers" />
          <StatCard loading={loading} value={fmtCompact(ov?.devices_offline)} label="Offline" icon={WifiOff} color={TILE.red} href="/dataloggers" />
          <StatCard loading={loading} value={fmtCompact(ov?.active_faults)} label="Active Faults" icon={Siren} color={TILE.orange} href="/alerts" />
          <StatCard loading={loading} value={<>{pv} <Unit>{pu}</Unit></>} label="Live Power" icon={Zap} color={TILE.brand} />
          <StatCard loading={loading} value={<>{tv} <Unit>{tu}</Unit></>} label="Today's Energy" icon={BatteryCharging} color={TILE.teal} />
          <StatCard loading={loading} value={<>{lv} <Unit>{lu}</Unit></>} label="Lifetime Energy" icon={Sun} color={TILE.yellow} />
          <StatCard
            loading={loading}
            value={ov?.total_capacity_w ? <>{cv} <Unit>{cu}</Unit></> : "—"}
            label="Installed Capacity"
            sub={ov?.total_capacity_w ? `${((ov.live_power_w / ov.total_capacity_w) * 100).toFixed(1)}% utilised now` : "capacity not set on loggers"}
            icon={Gauge}
            color={TILE.blue}
          />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Logger Status" actions={<span className="text-[12px] text-muted">{ov ? `${ov.devices_total.toLocaleString("en-IN")} loggers` : ""}</span>} />
          <StatusBreakdown ov={ov} />
        </Card>
        <Card>
          <CardHeader title="Environmental Impact" />
          <div className="grid grid-cols-3 gap-3 px-4 pb-4">
            <Impact icon={Leaf} label="CO₂ avoided" value={ov ? fmtMass(ov.co2_avoided_kg) : null} />
            <Impact icon={Factory} label="Coal saved" value={ov ? fmtMass(ov.coal_saved_kg) : null} />
            <Impact icon={Sprout} label="Trees equivalent" value={ov ? fmtCompact(ov.trees_equivalent) : null} />
          </div>
          <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-[12px] text-muted">
            <Thermometer className="size-3.5" /> Average inverter temperature <b className="ml-auto text-ink">{fmtNum(ov?.avg_temperature_c, 1, "°C")}</b>
          </div>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <GenerationCard title="Fleet generation" poll={poll} />
        <EnergySummaryCard />
      </section>

      <ComparisonCard />
    </div>
  );
}

function fmtMass(kg: number) {
  if (kg >= 1e6) return `${(kg / 1e6).toFixed(2)} kt`;
  if (kg >= 1000) return `${(kg / 1000).toFixed(1)} t`;
  return `${kg.toFixed(0)} kg`;
}

function Impact({ icon: Icon, label, value }: { icon: typeof Leaf; label: string; value: string | null }) {
  return (
    <div className="rounded-md bg-[#f0f8f1] px-3 py-3">
      <Icon className="size-4 text-green-700" />
      <div className="tnum mt-1.5 text-[16px] font-semibold">{value ?? <Skeleton className="h-5 w-12" />}</div>
      <div className="text-[11.5px] text-muted">{label}</div>
    </div>
  );
}

function StatusBreakdown({ ov }: { ov: Overview | undefined }) {
  const total = ov?.devices_total || 0;
  return (
    <div className="px-4 pb-5">
      <div className="flex h-3 overflow-hidden rounded-full bg-[#eef0f5]">
        {ov &&
          STATUS_ORDER.map((s) => {
            const n = ov.status_breakdown[s] ?? 0;
            return n ? <div key={s} className={`${STATUS[s].dot} h-full transition-[width] duration-700`} style={{ width: `${(n / Math.max(1, total)) * 100}%` }} title={`${STATUS[s].label}: ${n}`} /> : null;
          })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {STATUS_ORDER.map((s) => (
          <div key={s} className="rounded-md border border-line px-3 py-2.5" title={STATUS[s].hint}>
            <div className="flex items-center gap-1.5 text-[12px] text-muted">
              <span className={`size-2 rounded-full ${STATUS[s].dot}`} />
              {STATUS[s].label}
            </div>
            <div className="tnum mt-1 text-[18px] font-semibold">{ov ? (ov.status_breakdown[s] ?? 0).toLocaleString("en-IN") : <Skeleton className="h-5 w-10" />}</div>
            <div className="text-[11px] text-faint">{ov && total ? `${(((ov.status_breakdown[s] ?? 0) / total) * 100).toFixed(1)}%` : " "}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const COMPARE_TOP = 8;
const PALETTE = ["#f2603f", "#2f8cf0", "#22a447", "#a855f7", "#eab308", "#0d9488", "#ec4899", "#64748b"];

/** comparison/ returns every logger; we chart the top producers so 1,000 series stay readable. */
function ComparisonCard() {
  const { data } = useApi<Comparison>("/devices/devices/comparison/?range=7d", { refreshInterval: 10 * 60_000 });
  const option = useMemo(() => {
    if (!data) return null;
    const ranked = [...data.series]
      .map((s) => ({ ...s, total: s.values.reduce<number>((a, v) => a + (v ?? 0), 0) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, COMPARE_TOP);
    return {
      color: PALETTE,
      grid: { left: 64, right: 16, top: 16, bottom: 64 },
      tooltip: { ...TOOLTIP, valueFormatter: (v: number | null) => (v == null ? "not reported" : fmtEnergy(v)) },
      legend: { bottom: 0, type: "scroll", icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: "#4b5563", fontSize: 11.5 } },
      xAxis: { type: "category", data: data.buckets.map(fmtShortDate), ...AXIS, splitLine: { show: false } },
      yAxis: { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => `${v} kWh` } },
      series: ranked.map((s) => ({ type: "bar", name: s.name, data: s.values, barMaxWidth: 10, itemStyle: { borderRadius: [2, 2, 0, 0] } })),
    };
  }, [data]);

  return (
    <Card>
      <CardHeader
        title={`Top ${COMPARE_TOP} plants: daily energy, last 7 days`}
        actions={data && <span className="text-[12px] text-muted">ranked from {data.series.length.toLocaleString("en-IN")} loggers</span>}
      />
      {option ? <EChart option={option} height={320} className="px-2 pb-2" notMerge /> : <div className="px-4 pb-4"><Skeleton className="h-[300px] w-full" /></div>}
      <div className="border-t border-line px-4 py-2.5 text-[12px] text-muted">
        Open a logger from <Link href="/dataloggers" className="font-medium text-brand-600 hover:underline">Dataloggers</Link> to see its own history.
      </div>
    </Card>
  );
}
