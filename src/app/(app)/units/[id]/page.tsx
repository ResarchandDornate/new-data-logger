"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Check, Clock, Copy, Info, MemoryStick, Microchip, Signal, Thermometer, TriangleAlert } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { Card, CardHeader, Field, Skeleton } from "@/components/ui/primitives";
import { DateInput } from "@/components/ui/DateRange";
import { PowerGauge } from "@/components/charts/PowerGauge";
import { EChart, AXIS, TOOLTIP } from "@/components/charts/EChart";
import { qs, useApi } from "@/lib/api";
import { useNow } from "@/lib/realtime/hooks";
import { MONTHS_LONG, energyParts, fmtAgo, fmtDateTime, fmtEnergy, fmtPower, fmtTime, fromDateInput, powerParts, rssiLabel, startOfToday, toDateInput } from "@/lib/format";
import type { HistoryResponse } from "@/lib/types";
import { useTelemetry, useUnit } from "./useUnit";

export default function UnitDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { data: unit } = useUnit(id);
  const tele = useTelemetry(id);
  const now = useNow(5000);

  const online = tele?.online ?? unit?.live.online ?? false;
  const capacity = unit?.capacityW ?? tele?.capacityW ?? 0;
  const power = online ? (tele?.power ?? unit?.live.power ?? 0) : 0;
  const pct = capacity ? (power / capacity) * 100 : 0;
  const [pv, pu] = powerParts(power);
  const [ev, eu] = energyParts(tele?.todayEnergy ?? unit?.live.todayEnergy);
  const lastSeen = tele?.ts ?? unit?.live.lastSeen;
  const sig = rssiLabel(tele?.rssi);
  const loading = !unit;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard loading={loading} value={<span className="text-[15px]">{fmtDateTime(lastSeen)}</span>} label="Last Communication" sub={lastSeen ? fmtAgo(lastSeen, now) : undefined} icon={Clock} color={TILE.blue} />
        <StatCard loading={loading} value={`${(tele?.temperature ?? 0).toFixed(2)} °C`} label="Inverter Temperature" icon={Thermometer} color={TILE.orange} />
        <StatCard loading={loading} value={tele?.faults ?? unit?.live.faults ?? 0} label="Active Faults" icon={TriangleAlert} color={TILE.red} />
        <StatCard
          loading={loading}
          value={<span className="text-[15px]">{sig.label}</span>}
          label={
            <span className="inline-flex items-center gap-1">
              Signal Strength <Info className="size-3 text-faint" aria-label="Data logger cellular/Wi-Fi RSSI in dBm" />
            </span>
          }
          icon={Signal}
          color={TILE.green}
        />
        <StatCard loading={loading} value={unit?.dongleFirmware} label="Dongle Firmware Version" icon={Microchip} color={TILE.purple} />
        <StatCard loading={loading} value={unit?.inverterFirmware ?? <span className="italic text-muted">N/A</span>} label="Inverter Firmware Version" icon={MemoryStick} color={TILE.pink} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
        <Card className="p-4">
          <PowerGauge percent={pct} />
          <div className="mt-2 grid grid-cols-2 gap-3">
            <MiniStat value={<>{pv} <span className="text-[12px] font-medium text-muted">{pu} / {fmtPower(capacity)}</span></>} label="Power" />
            <MiniStat value={<>{ev} <span className="text-[12px] font-medium text-muted">{eu}</span></>} label="Todays Energy" />
          </div>
        </Card>
        <Card className="space-y-4 p-5">
          {unit ? (
            <>
              <Field label="Inverter Serial Number">
                <CopyText text={unit.id} className="text-[17px] font-semibold italic text-brand-600" />
              </Field>
              <Field label="Data logger ID">
                <CopyText text={unit.dataLoggerId} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Inverter Make">{unit.make}</Field>
                <Field label="Inverter Model">{unit.modelName}</Field>
                <Field label="Site">{unit.siteName}, {unit.city}</Field>
                <Field label="Agency">{unit.agencyName}</Field>
                <Field label="Registered At">{fmtDateTime(unit.registeredAt)}</Field>
                <Field label="Last Modified At">{fmtDateTime(unit.modifiedAt)}</Field>
              </div>
            </>
          ) : (
            Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9 w-2/3" />)
          )}
        </Card>
      </div>

      <PowerCard id={id} livePoint={tele && online ? [tele.ts, tele.power] : null} />
      <EnergyCard id={id} />
    </div>
  );
}

function MiniStat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-md border border-line border-l-[3px] border-l-brand-500 px-3 py-2">
      <div className="tnum text-[17px] font-semibold">{value}</div>
      <div className="text-[11.5px] text-muted">{label}</div>
    </div>
  );
}

function CopyText({ text, className }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={className ?? "break-all"}>{text}</span>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
        className="rounded p-0.5 text-muted hover:text-ink"
        aria-label="Copy"
      >
        {done ? <Check className="size-3.5 text-green-600" /> : <Copy className="size-3.5" />}
      </button>
    </span>
  );
}

// ------------------------------------------------------------------ power curve
function PowerCard({ id, livePoint }: { id: string; livePoint: [number, number] | null }) {
  const [day, setDay] = useState(toDateInput(Date.now()));
  const from = fromDateInput(day);
  const isToday = from === startOfToday();
  const { data } = useApi<HistoryResponse>(`/api/units/${id}/history${qs({ keys: "active-power", from, to: fromDateInput(day, true) })}`, {
    refreshInterval: isToday ? 60_000 : 0,
  });

  const { option, max, avg } = useMemo(() => {
    const pts = (data?.points ?? []).filter((p) => p[1] != null) as [number, number][];
    const last = pts.length ? pts[pts.length - 1][0] : 0;
    if (isToday && livePoint && livePoint[0] > last + 30_000) pts.push(livePoint);
    let max: [number, number] | null = null;
    let sum = 0;
    let n = 0;
    for (const p of pts) {
      if (!max || p[1] > max[1]) max = p;
      if (p[1] > 0) {
        sum += p[1];
        n++;
      }
    }
    return {
      max,
      avg: n ? sum / n : 0,
      option: {
        grid: { left: 64, right: 16, top: 16, bottom: 28 },
        tooltip: { ...TOOLTIP, valueFormatter: (v: number) => `${v.toFixed(2)} W` },
        xAxis: { type: "time", ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => fmtTime(v).replace(":00", "") } },
        yAxis: { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => `${v.toFixed(2)} w` } },
        series: [
          {
            type: "line",
            name: "Power",
            data: pts,
            symbol: "circle",
            symbolSize: 4,
            showSymbol: pts.length < 300,
            lineStyle: { width: 2, color: "#f97316" },
            itemStyle: { color: "#f97316" },
            areaStyle: {
              color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(249,115,22,.85)" }, { offset: 1, color: "rgba(249,115,22,.08)" }] },
            },
          },
        ],
      },
    };
  }, [data, livePoint, isToday]);

  return (
    <Card>
      <CardHeader title="Power" actions={<DateInput value={day} onChange={setDay} />} />
      {data && !data.points.length ? (
        <div className="grid h-[300px] place-items-center text-muted">No data for this day</div>
      ) : (
        <EChart option={option} height={300} className="px-2" notMerge />
      )}
      <div className="flex flex-wrap gap-2 px-4 pb-4">
        <span className="rounded bg-brand-50 px-2 py-1 text-[11.5px] font-medium text-brand-700">
          Maximum: {max ? `${max[1].toFixed(2)} W at ${fmtDateTime(max[0])}` : "–"}
        </span>
        <span className="rounded bg-brand-50 px-2 py-1 text-[11.5px] font-medium text-brand-700">Average: {avg.toFixed(2)} W</span>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ energy per day
function EnergyCard({ id }: { id: string }) {
  const nowD = new Date();
  const [month, setMonth] = useState(nowD.getMonth());
  const [year, setYear] = useState(nowD.getFullYear());
  const { data } = useApi<{ days: { day: number; date: number; kwh: number | null }[] }>(`/api/units/${id}/energy${qs({ year, month })}`, { refreshInterval: 5 * 60_000 });

  const total = data?.days.reduce((s, d) => s + (d.kwh ?? 0), 0) ?? 0;
  const option = useMemo(() => {
    const days = data?.days ?? [];
    const peak = Math.max(1, ...days.map((d) => d.kwh ?? 0));
    return {
      grid: { left: 64, right: 16, top: 16, bottom: 28 },
      tooltip: {
        ...TOOLTIP,
        trigger: "item",
        formatter: (p: { dataIndex: number }) => {
          const d = days[p.dataIndex];
          return `${d.day} ${MONTHS_LONG[month]}<br/><b>${d.kwh == null ? "Not yet" : fmtEnergy(d.kwh)}</b>`;
        },
      },
      xAxis: { type: "category", data: days.map((d) => d.day), ...AXIS, splitLine: { show: false } },
      yAxis: { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => `${v.toFixed(2)} kWh` } },
      series: [
        {
          type: "bar",
          barMaxWidth: 14,
          data: days.map((d) =>
            d.kwh == null ? { value: peak * 0.03, itemStyle: { color: "#9aa1ae" } } : { value: d.kwh, itemStyle: { color: "#2f9bf0", borderRadius: [2, 2, 0, 0] } },
          ),
        },
      ],
    };
  }, [data, month]);

  const years = Array.from({ length: 4 }, (_, i) => nowD.getFullYear() - i);
  const sel = "h-8 rounded-md border border-line bg-white px-2 text-[12.5px] outline-none focus:border-brand-400";

  return (
    <Card>
      <CardHeader
        title="Energy"
        actions={<span className="tnum text-[12px] text-muted">Month total: <b className="text-ink">{fmtEnergy(total)}</b></span>}
      >
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={sel} aria-label="Month">
          {MONTHS_LONG.map((m, i) => (
            <option key={m} value={i} disabled={year === nowD.getFullYear() && i > nowD.getMonth()}>
              {m}
            </option>
          ))}
        </select>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={sel} aria-label="Year">
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </CardHeader>
      <EChart option={option} height={280} className="px-2 pb-2" />
    </Card>
  );
}
