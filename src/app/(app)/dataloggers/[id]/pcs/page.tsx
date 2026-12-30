"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BatteryCharging, BatteryFull, Clock, Lock, Thermometer, TriangleAlert, Zap } from "lucide-react";
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { Flow, PcsConnPill, PcsStateBadge } from "@/components/pcs/bits";
import { PcsInfoCard, PcsLivePanels, PcsStatusCard } from "@/components/pcs/PcsPanels";
import { PcsFaults } from "@/components/pcs/PcsFaults";
import { PcsCommands } from "@/components/pcs/PcsCommands";
import { usePcsUnits } from "@/components/pcs/data";
import { useDeviceStatus, useNow } from "@/lib/realtime/hooks";
import { DASH, fmtAgo, fmtDateTime, num } from "@/lib/format";
import { loggerStatusOf, pcsConnection, pcsLabel, v } from "@/lib/pcs";
import { useDevice, useDeviceId } from "../data";

// ECharts-heavy: split into its own chunk and only fetched when the tab renders.
const PcsCharts = dynamic(() => import("@/components/pcs/PcsCharts"), {
  ssr: false,
  loading: () => (
    <Card className="p-4">
      <Skeleton className="h-[260px] w-full" />
    </Card>
  ),
});

export default function PcsTab() {
  return (
    <Suspense>
      <PcsTabInner />
    </Suspense>
  );
}

/**
 * Battery PCS of one logger (schema ornate-pcs-1). STRICTLY READ-ONLY: nothing on this page
 * sends anything to the logger. Live values refresh every 15 s, histories every 60 s.
 */
function PcsTabInner() {
  const id = useDeviceId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { data: device } = useDevice(id);
  const { heardAt } = useDeviceStatus(device);
  const { data, error, isLoading, mutate } = usePcsUnits(id);
  const now = useNow(5_000);

  const units = data?.units ?? [];
  const wanted = num(params.get("pcs"));
  const unit = units.find((u) => u.pcs_id === wanted) ?? units[0];
  const pcsId = unit?.pcs_id ?? null;
  const reading = unit?.latest ?? null;
  const x = reading?.values ?? {};
  // logger-wide: the backend keeps the status message on pcs 1 only
  const loggerStatus = loggerStatusOf(units, unit);
  const s = loggerStatus.status ?? null;
  const conn = pcsConnection(unit, s?.pcs_link, device, now || Date.now(), heardAt);
  const arrived = unit?.last_received_at ?? null;
  const faults = num(s?.faults) ?? num(x.FAULTS);

  if (data && !units.length)
    return (
      <Card>
        <EmptyState
          title="No battery PCS on this logger"
          hint="This logger has no battery PCS connected. Readings, faults and status will appear here automatically once a PCS is connected to this logger."
          icon={<BatteryCharging className="size-5" />}
        />
      </Card>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-semibold">{unit ? pcsLabel(unit) : "Battery PCS"}</h2>
        {unit && <PcsConnPill conn={conn} />}
        {unit && <PcsStateBadge ist={x.IST} state={x.STATE ?? s?.pcs_state} />}
        <span className="text-[12px] text-muted" title={reading ? `logger clock ${fmtDateTime(reading.timestamp)}` : undefined}>
          {unit ? (arrived ? `last reading received ${fmtAgo(arrived, now || Date.now())}` : "no reading received yet") : ""}
          {reading?.uplink ? ` · via ${reading.uplink}` : ""}
          {reading?.source ? ` · PCS port ${reading.source}` : ""}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-chip px-2 py-[1px] text-[11px] font-medium text-muted" title="This portal never sends commands to a PCS">
            <Lock className="size-3" /> Read-only
          </span>
          {units.length > 1 && (
            <MultiSelect
              single
              options={units.map((u) => ({ value: String(u.pcs_id), label: pcsLabel(u), hint: u.asn ?? undefined }))}
              value={pcsId != null ? [String(pcsId)] : []}
              onChange={(val) => val.length && router.replace(`${pathname}?pcs=${val[0]}`, { scroll: false })}
              placeholder="PCS unit"
              width={180}
            />
          )}
        </div>
      </div>
      {conn.status !== "live" && unit && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-800">
          <b>{conn.reason}.</b>
          {s?.pcs_error ? <> PCS error: {String(s.pcs_error)}.</> : null} Values below are from the last reading{reading ? ` (logger clock ${fmtDateTime(reading.timestamp)})` : ""}.
        </div>
      )}
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          loading={isLoading && !data}
          value={<Flow value={x.POW} />}
          label="Active power (+ discharge / − charge)"
          sub={x.PSET != null ? <>setpoint <Flow value={x.PSET} /></> : undefined}
          icon={Zap}
          color={TILE.orange}
        />
        <StatCard
          loading={isLoading && !data}
          value={v(x.VBAT, "V", 1)}
          label="Battery voltage"
          sub={<>current <Flow value={x.IBAT} unit="A" digits={1} /></>}
          icon={BatteryFull}
          color={TILE.green}
        />
        <StatCard loading={isLoading && !data} value={DASH} label="State of charge" sub="from the battery's BMS; the PCS has no SOC register" icon={BatteryCharging} color={TILE.teal} />
        <StatCard
          loading={isLoading && !data}
          value={faults ?? DASH}
          label="Active faults"
          sub={faults ? "see the fault list below" : undefined}
          icon={TriangleAlert}
          color={faults ? TILE.red : TILE.sky}
        />
        <StatCard loading={isLoading && !data} value={v(x.TIGBT, "°C", 1)} label="IGBT temperature" sub={`ambient ${v(x.TAMB, "°C", 1)}`} icon={Thermometer} color={TILE.pink} />
        <StatCard
          loading={isLoading && !data}
          value={<span className="text-[15px]">{fmtDateTime(arrived)}</span>}
          label="Last reading received"
          sub={reading ? `logger clock ${fmtDateTime(reading.timestamp)}${reading.queued_offline ? " · from backlog" : ""}` : "never"}
          icon={Clock}
          color={TILE.blue}
        />
      </div>

      <PcsLivePanels reading={reading} />

      {pcsId != null && <PcsCharts id={id} pcsId={pcsId} />}

      <PcsFaults id={id} pcsId={pcsId} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PcsStatusCard unit={unit} status={loggerStatus.status} statusAt={loggerStatus.at} />
        <PcsInfoCard unit={unit} />
      </div>

      <PcsCommands id={id} pcsId={pcsId} />

      {reading?.raw && Object.keys(reading.raw).length > 0 && (
        <details className="rounded-lg border border-line bg-surface px-4 py-3 shadow-card">
          <summary className="cursor-pointer text-[13px] font-semibold">
            Raw registers <Badge>{Object.keys(reading.raw).length}</Badge> <span className="font-normal text-muted">for checking the decoding</span>
          </summary>
          <dl className="mt-3 space-y-1.5">
            {Object.entries(reading.raw).map(([k, hex]) => (
              <div key={k} className="grid grid-cols-[72px_1fr] gap-3 text-[12px]">
                <dt className="font-medium text-muted">{k}</dt>
                <dd className="tnum break-all text-ink/80">{String(hex)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
