"use client";

import { useMemo } from "react";
import Link from "next/link";
import { BatteryCharging, Building2, Cpu, Factory, Gauge, Globe, IdCard, Siren, Users, Wifi, WifiOff, Zap } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { Card, CardHeader, ErrorBanner } from "@/components/ui/primitives";
import { EChart, AXIS, TOOLTIP } from "@/components/charts/EChart";
import { useApi } from "@/lib/api";
import { useLive } from "@/lib/realtime/store";
import { fmtCompact, fmtPower, fmtTime, energyParts, powerParts } from "@/lib/format";
import { ZONE_NAME } from "@/components/ui/colors";
import type { FleetStats } from "@/lib/types";

export default function DashboardPage() {
  const { data: initial, error, mutate } = useApi<FleetStats>("/api/stats");
  const live = useLive((s) => s.stats);
  const stats = live ?? initial;
  const loading = !stats;

  return (
    <div className="space-y-6">
      {error && !stats && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <section>
        <h1 className="mb-3 text-[17px] font-semibold">Overall Statistics</h1>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard loading={loading} value={fmtCompact(stats?.units)} label="Units" icon={Cpu} color={TILE.pink} href="/units" />
          <StatCard loading={loading} value={fmtCompact(stats?.connected)} label="Connected Units" icon={Wifi} color={TILE.green} href="/units?status=online" />
          <StatCard loading={loading} value={fmtCompact(stats?.disconnected)} label="Disconnected Units" icon={WifiOff} color={TILE.red} href="/units?status=offline" />
          <StatCard loading={loading} value={fmtCompact(stats?.sites)} label="Sites" icon={Factory} color={TILE.sky} href="/sites" />
          <StatCard loading={loading} value={fmtCompact(stats?.agencies)} label="Agencies" icon={Building2} color={TILE.purple} href="/agencies" />
          <StatCard loading={loading} value={fmtCompact(stats?.users)} label="Users" icon={Users} color={TILE.orange} href="/iam/users" />
          <StatCard loading={loading} value={fmtCompact(stats?.roles)} label="Roles" icon={IdCard} color={TILE.blue} href="/iam/roles" />
          <StatCard loading={loading} value={fmtCompact(stats ? Object.keys(stats.zones).length : undefined)} label="Zones" icon={Globe} color={TILE.yellow} href="/zones" />
        </div>
      </section>

      <LiveFleet stats={stats} loading={loading} />
    </div>
  );
}

function LiveFleet({ stats, loading }: { stats: FleetStats | undefined; loading: boolean }) {
  const [pv, pu] = powerParts(stats?.powerW);
  const [ev, eu] = energyParts(stats?.todayEnergyKWh);
  const util = stats && stats.capacityW ? (stats.powerW / stats.capacityW) * 100 : 0;

  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[17px] font-semibold">Live Fleet</h2>
        <span className="text-[12px] text-muted">updates every 2 s</span>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={loading} value={<>{pv} <span className="text-[13px] font-medium text-muted">{pu}</span></>} label="Current Generation" icon={Zap} color={TILE.brand} />
        <StatCard loading={loading} value={<>{ev} <span className="text-[13px] font-medium text-muted">{eu}</span></>} label="Today's Energy" icon={BatteryCharging} color={TILE.teal} />
        <StatCard loading={loading} value={`${util.toFixed(1)}%`} label="Fleet Utilisation" sub={stats ? `of ${fmtPower(stats.capacityW)} installed` : undefined} icon={Gauge} color={TILE.blue} />
        <StatCard
          loading={loading}
          value={fmtCompact(stats?.alerts24h)}
          label="Alerts (24 h)"
          sub={stats ? `${stats.unitsWithFaults} units with active faults` : undefined}
          icon={Siren}
          color={TILE.red}
          href="/alerts"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Fleet Generation Today" />
          <FleetPowerChart />
        </Card>
        <Card>
          <CardHeader title="Connectivity by Zone" actions={<Link href="/zones" className="text-[12px] font-medium text-brand-600 hover:underline">Zones</Link>} />
          <ZoneBars stats={stats} />
        </Card>
      </div>
    </section>
  );
}

function FleetPowerChart() {
  const { data } = useApi<{ points: [number, number][] }>("/api/fleet/power", { refreshInterval: 5 * 60_000 });
  const live = useLive((s) => s.statsHistory);

  const option = useMemo(() => {
    const base = data?.points ?? [];
    const lastTs = base.length ? base[base.length - 1][0] : 0;
    const series = [...base, ...live.filter(([t]) => t > lastTs)];
    return {
      grid: { left: 56, right: 18, top: 16, bottom: 28 },
      tooltip: { ...TOOLTIP, valueFormatter: (v: number) => fmtPower(v) },
      xAxis: { type: "time", ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => fmtTime(v) } },
      yAxis: { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => fmtPower(v, 0) } },
      series: [
        {
          type: "line",
          name: "Fleet power",
          data: series,
          showSymbol: false,
          smooth: 0.3,
          sampling: "lttb",
          lineStyle: { width: 2, color: "#f2603f" },
          areaStyle: {
            color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(242,96,63,.35)" }, { offset: 1, color: "rgba(242,96,63,.02)" }] },
          },
        },
      ],
    };
  }, [data, live]);

  return <EChart option={option} height={280} className="px-2 pb-2" />;
}

function ZoneBars({ stats }: { stats: FleetStats | undefined }) {
  const zones = Object.entries(stats?.zones ?? {});
  return (
    <div className="space-y-4 px-4 pb-5 pt-2">
      {zones.map(([id, z]) => {
        const pct = z.units ? (z.online / z.units) * 100 : 0;
        return (
          <div key={id}>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="font-medium">{ZONE_NAME[id] ?? id}</span>
              <span className="tnum text-[12px] text-muted">
                <span className="font-semibold text-ink">{z.online}</span> / {z.units} online · {fmtPower(z.powerW)}
              </span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-red-100">
              <div className="h-full rounded-full bg-green-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
      {!zones.length && <div className="py-8 text-center text-muted">Waiting for live data…</div>}
    </div>
  );
}

