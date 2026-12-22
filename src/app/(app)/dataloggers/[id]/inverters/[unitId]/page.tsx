"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock, Gauge, Thermometer, TriangleAlert, Zap, Activity } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { Badge, Card, CardHeader, Field, Skeleton } from "@/components/ui/primitives";
import { CopyText, MiniStat } from "@/components/ui/CopyText";
import { PowerGauge } from "@/components/charts/PowerGauge";
import { EnergySummaryCard, GenerationCard } from "@/components/charts/cards";
import { UnitState } from "@/components/devices/UnitState";
import { qs, useApi } from "@/lib/api";
import { usePollMs } from "@/lib/realtime/hooks";
import { DASH, energyParts, fmtDateTime, fmtNum, fmtPower, num, powerParts } from "@/lib/format";
import type { Paged, PvInput, Reading } from "@/lib/types";
import { useDeviceId, useUnitPresence, useUnits } from "../../data";

const Unit = ({ children }: { children: React.ReactNode }) => <span className="text-[12px] font-medium text-muted">{children}</span>;

export default function InverterPage() {
  const id = useDeviceId();
  const unitId = Number(useParams<{ unitId: string }>().unitId);
  const poll = usePollMs();
  const { data: units } = useUnits(id);
  const unit = units?.units.find((u) => u.unit_id === unitId);
  const presence = useUnitPresence(id).get(unitId);
  // newest full reading for strings / MPPT / per-phase values
  const { data: rd } = useApi<Paged<Reading>>(`/devices/readings/${qs({ device: id, inverter_id: unitId, page_size: 1, range: "7d" })}`, { refreshInterval: poll });
  const reading = rd?.results[0];

  const l = unit?.latest;
  const ratedW = (unit?.rated_kw ?? 0) * 1000;
  const pct = ratedW && l?.power != null ? (l.power / ratedW) * 100 : 0;
  const [pv, pu] = powerParts(l?.power);
  const [ev, eu] = energyParts(l?.today_energy_kwh);
  const [tv, tu] = energyParts(l?.total_energy_kwh);

  if (units && !unit)
    return (
      <Card className="p-8 text-center text-muted">
        Inverter #{unitId} is not configured on this logger. <Link href={`/dataloggers/${id}/inverters`} className="font-medium text-brand-600 hover:underline">Back to inverters</Link>
      </Card>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <Link href={`/dataloggers/${id}/inverters`} className="rounded-md p-1 text-muted hover:bg-surface hover:text-ink" aria-label="Back to inverters">
          <ArrowLeft className="size-4" />
        </Link>
        <h2 className="text-[16px] font-semibold">{unit?.name ?? <Skeleton className="h-5 w-40" />}</h2>
        {unit && <UnitState state={presence?.state ?? unit.state} reason={presence?.reason ?? unit.state_reason} />}
        {presence?.state === "online" && presence.zeroSince != null && <span className="text-[12px] text-muted">{presence.reason}</span>}
        {l?.queued_offline && <Badge tone="blue">replaying buffered data</Badge>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard loading={!unit} value={<span className="text-[15px]">{fmtDateTime(l?.timestamp)}</span>} label="Last Reading" icon={Clock} color={TILE.blue} />
        <StatCard loading={!unit} value={fmtNum(l?.internal_temperature, 1, "°C")} label="Internal Temperature" sub={reading ? `heatsink ${fmtNum(reading.heatsink_temperature, 1, "°C")}` : undefined} icon={Thermometer} color={TILE.orange} />
        <StatCard
          loading={!unit}
          value={l?.active_faults.length ?? 0}
          label="Active Faults"
          sub={l?.active_alarms.length ? `${l.active_alarms.length} alarm(s)` : l?.night_faults_hidden ? "night-time faults hidden" : undefined}
          icon={TriangleAlert}
          color={TILE.red}
        />
        <StatCard loading={!unit} value={fmtNum(l?.efficiency, 2, "%")} label="Efficiency" icon={Gauge} color={TILE.green} />
        <StatCard loading={!unit} value={fmtNum(l?.grid_frequency, 2, "Hz")} label={l?.grid_connected ? "Grid Frequency" : "Grid not connected"} sub={`PF ${fmtNum(l?.power_factor, 3)}`} icon={Activity} color={TILE.purple} />
        <StatCard loading={!unit} value={fmtPower(l?.total_dc_power)} label="DC Power" sub={reading ? `Δ AC−DC ${fmtNum(reading.delta, 0, "W")}` : undefined} icon={Zap} color={TILE.pink} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <PowerGauge percent={pct} />
          <div className="mt-2 grid grid-cols-3 gap-3">
            <MiniStat value={<>{pv} <Unit>{pu}</Unit></>} label={ratedW ? `Power of ${fmtPower(ratedW)}` : "Power"} />
            <MiniStat value={<>{ev} <Unit>{eu}</Unit></>} label="Today's Energy" />
            <MiniStat value={<>{tv} <Unit>{tu}</Unit></>} label="Lifetime Energy" />
          </div>
        </Card>
        <Card className="space-y-4 p-5">
          {unit ? (
            <>
              <Field label="Inverter Serial Number">
                {unit.serial_number ? <CopyText text={unit.serial_number} className="text-[17px] font-semibold italic text-brand-600" /> : DASH}
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Unit ID / Modbus slave">#{unit.unit_id}</Field>
                <Field label="Logger slot">{unit.logger_slot ?? DASH}</Field>
                <Field label="Rated power">{fmtNum(unit.rated_kw, 1, "kW")}</Field>
                <Field label="Rated voltage">{fmtNum(unit.rated_v, 0, "V")}</Field>
                <Field label="MPPTs / strings">{`${unit.n_mppt ?? DASH} / ${unit.n_str ?? DASH}`}</Field>
                <Field label="Readings stored">{unit.reading_count.toLocaleString("en-IN")}</Field>
                <Field label="Runtime today / total">{reading ? `${fmtNum(reading.today_runtime_hours, 1, "h")} / ${fmtNum(reading.total_runtime_hours, 0, "h")}` : DASH}</Field>
                <Field label="Insulation / leakage">{reading ? `${fmtNum(reading.insulation_resistance, 0, "kΩ")} / ${fmtNum(reading.leakage_current, 1, "mA")}` : DASH}</Field>
              </div>
            </>
          ) : (
            Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-9 w-2/3" />)
          )}
        </Card>
      </div>

      {(l?.active_faults.length || l?.active_alarms.length) ? (
        <Card className="flex flex-wrap items-center gap-2 px-4 py-3">
          <span className="font-semibold">Active now:</span>
          {l?.active_faults.map((f, i) => <Badge key={`f${i}`} tone="red">{f}</Badge>)}
          {l?.active_alarms.map((a, i) => <Badge key={`a${i}`} tone="amber">{a}</Badge>)}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <InputsTable title="MPPT Inputs" rows={reading?.mppt_inputs} loading={!rd} />
        <InputsTable title="PV Strings" rows={reading?.pv_strings} loading={!rd} />
      </div>

      <Card>
        <CardHeader title="AC Per Phase" actions={<span className="text-[12px] text-muted">{reading ? fmtDateTime(reading.timestamp) : ""}</span>} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left">
            <thead>
              <tr className="bg-thead text-[12px]">
                <th className="h-9 px-4 font-semibold">Phase</th>
                <th className="px-3 font-semibold">Voltage (L-N)</th>
                <th className="px-3 font-semibold">Voltage (L-L)</th>
                <th className="px-3 font-semibold">Current</th>
              </tr>
            </thead>
            <tbody>
              {(["a", "b", "c"] as const).map((p, i) => (
                <tr key={p} className="border-t border-line">
                  <td className="h-10 px-4 font-medium uppercase">{p}</td>
                  <td className="tnum px-3">{fmtNum(reading?.[`voltage_${p}`], 1, "V")}</td>
                  <td className="tnum px-3">{fmtNum(reading?.[`voltage_${["ab", "bc", "ca"][i]}`], 1, "V")}</td>
                  <td className="tnum px-3">{fmtNum(reading?.[`current_${p}`], 2, "A")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <GenerationCard device={id} inverterId={unitId} title="Inverter" poll={poll} />
      <EnergySummaryCard device={id} inverterId={unitId} />

      {reading?.metrics && Object.keys(reading.metrics).length > 0 && (
        <Card>
          <CardHeader title="Raw Metrics" actions={<span className="text-[12px] text-muted">keys the schema doesn&apos;t model</span>} />
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-lg border-t border-line bg-line sm:grid-cols-4">
            {Object.entries(reading.metrics).map(([k, v]) => (
              <div key={k} className="bg-surface px-4 py-2.5">
                <div className="text-[11px] text-muted">{k}</div>
                <div className="break-all text-[12.5px] font-medium">{typeof v === "object" ? JSON.stringify(v) : String(v)}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function InputsTable({ title, rows, loading }: { title: string; rows: PvInput[] | undefined; loading: boolean }) {
  const total = rows?.reduce((s, r) => s + (num(r.power) ?? 0), 0);
  return (
    <Card>
      <CardHeader title={title} actions={rows?.length ? <span className="tnum text-[12px] text-muted">Σ {fmtPower(total)}</span> : null} />
      <table className="w-full text-left">
        <thead>
          <tr className="bg-thead text-[12px]">
            <th className="h-9 px-4 font-semibold">#</th>
            <th className="px-3 font-semibold">Voltage</th>
            <th className="px-3 font-semibold">Current</th>
            <th className="px-3 font-semibold">Power</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={4} className="px-4 py-3">
                <Skeleton className="h-4 w-full" />
              </td>
            </tr>
          )}
          {!loading && !rows?.length && (
            <tr>
              <td colSpan={4} className="px-4 py-6 text-center text-muted">
                Not reported by this inverter
              </td>
            </tr>
          )}
          {rows?.map((r) => (
            <tr key={r.index} className="border-t border-line">
              <td className="h-10 px-4 font-medium">{r.index}</td>
              <td className="tnum px-3">{fmtNum(r.voltage, 1, "V")}</td>
              <td className="tnum px-3">{fmtNum(r.current, 2, "A")}</td>
              <td className="tnum px-3">{fmtPower(r.power)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
