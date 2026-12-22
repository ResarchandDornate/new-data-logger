"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, CalendarRange, Download, X } from "lucide-react";
import { Button, Card, CardHeader, Segmented } from "@/components/ui/primitives";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { DateInput, DateRange } from "@/components/ui/DateRange";
import { EChart, AXIS, TOOLTIP } from "@/components/charts/EChart";
import { qs, useApi } from "@/lib/api";
import { DASH, fmtDateTime, fmtShortDate, fmtTime, num, toDateInput, toMs } from "@/lib/format";
import type { Paged, Reading } from "@/lib/types";
import { useDeviceId, useUnits } from "../data";

/** Numeric DeviceReading fields that make sense on a chart. */
const FIELDS: { key: string; label: string; unit: string }[] = [
  { key: "power", label: "AC Power", unit: "W" },
  { key: "total_dc_power", label: "DC Power", unit: "W" },
  { key: "dc_voltage", label: "DC Voltage", unit: "V" },
  { key: "dc_current", label: "DC Current", unit: "A" },
  { key: "current", label: "AC Current", unit: "A" },
  { key: "voltage_a", label: "Voltage A", unit: "V" },
  { key: "voltage_b", label: "Voltage B", unit: "V" },
  { key: "voltage_c", label: "Voltage C", unit: "V" },
  { key: "current_a", label: "Current A", unit: "A" },
  { key: "current_b", label: "Current B", unit: "A" },
  { key: "current_c", label: "Current C", unit: "A" },
  { key: "grid_frequency", label: "Grid Frequency", unit: "Hz" },
  { key: "power_factor", label: "Power Factor", unit: "" },
  { key: "reactive_power", label: "Reactive Power", unit: "var" },
  { key: "apparent_power", label: "Apparent Power", unit: "VA" },
  { key: "today_energy_kwh", label: "Today Energy", unit: "kWh" },
  { key: "efficiency", label: "Efficiency", unit: "%" },
  { key: "internal_temperature", label: "Internal Temperature", unit: "°C" },
  { key: "heatsink_temperature", label: "Heatsink Temperature", unit: "°C" },
  { key: "temperature", label: "Ambient Temperature", unit: "°C" },
  { key: "humidity", label: "Humidity", unit: "%" },
  { key: "insulation_resistance", label: "Insulation Resistance", unit: "kΩ" },
  { key: "leakage_current", label: "Leakage Current", unit: "mA" },
];
const META = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
const COLORS = ["#2f8cf0", "#22a447", "#f97316"];
const DAY = 86_400_000;

export default function ParametersTab() {
  const id = useDeviceId();
  const { data: units } = useUnits(id);
  const [unit, setUnit] = useState<string[]>([]);
  const [keys, setKeys] = useState<string[]>(["power", "dc_voltage", "internal_temperature"]);
  const [mode, setMode] = useState<"single" | "range">("single");
  const [day, setDay] = useState(toDateInput(Date.now()));
  const [from, setFrom] = useState(toDateInput(Date.now() - 6 * DAY));
  const [to, setTo] = useState(toDateInput(Date.now()));

  useEffect(() => {
    if (!unit.length && units?.units.length) setUnit([String(units.units[0].unit_id)]);
  }, [units, unit.length]);

  const window =
    mode === "single"
      ? { date: day }
      : { start: new Date(`${from}T00:00:00`).toISOString(), end: new Date(`${to}T23:59:59`).toISOString() };
  const path = unit.length ? `/devices/readings/${qs({ device: id, inverter_id: unit[0], interval: 15, page_size: 5000, ...window })}` : null;
  const { data, isLoading } = useApi<Paged<Reading>>(path);

  // rows arrive newest first
  const rows = useMemo(() => [...(data?.results ?? [])].reverse(), [data]);

  const option = useMemo(() => {
    const unitsUsed = [...new Set(keys.map((k) => META[k]?.unit ?? ""))];
    const multiDay = mode === "range" && from !== to;
    return {
      color: COLORS,
      grid: { left: 56, right: 24 + Math.max(0, unitsUsed.length - 1) * 56, top: 28, bottom: 56 },
      tooltip: {
        ...TOOLTIP,
        formatter: (ps: { seriesName: string; value: [number, number | null]; color: string; seriesIndex: number }[]) =>
          !ps.length
            ? ""
            : `<div style="margin-bottom:4px;color:#6b7280">${fmtDateTime(ps[0].value[0])}</div>` +
              ps
                .map((p) => `<div style="display:flex;gap:8px;align-items:center"><span style="width:8px;height:8px;border-radius:9px;background:${p.color}"></span>${p.seriesName}<b style="margin-left:auto;padding-left:12px">${p.value[1] ?? DASH}</b></div>`)
                .join(""),
      },
      legend: { bottom: 0, icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: "#4b5563", fontSize: 12 } },
      dataZoom: multiDay ? [{ type: "inside" }] : [],
      xAxis: { type: "time", ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => (multiDay ? fmtShortDate(v) : fmtTime(v)) } },
      yAxis: unitsUsed.map((u, i) => ({
        type: "value",
        name: u,
        nameTextStyle: { color: "#8a91a0", fontSize: 11 },
        position: i === 0 ? "left" : "right",
        offset: i > 1 ? (i - 1) * 56 : 0,
        ...AXIS,
        splitLine: i === 0 ? AXIS.splitLine : { show: false },
      })),
      series: keys.map((k) => ({
        type: "line",
        name: `${META[k]?.label ?? k}${META[k]?.unit ? ` (${META[k].unit})` : ""}`,
        yAxisIndex: unitsUsed.indexOf(META[k]?.unit ?? ""),
        data: rows.map((r) => [toMs(r.timestamp), num(r[k])]),
        symbol: "circle",
        symbolSize: 4,
        showSymbol: rows.length < 200,
        sampling: "lttb",
        connectNulls: false,
        lineStyle: { width: 1.8 },
        areaStyle: { opacity: 0.1 },
      })),
    };
  }, [rows, keys, mode, from, to]);

  function exportCsv() {
    const cols = ["timestamp", "inverter_id", ...FIELDS.map((f) => f.key)];
    const lines = [cols.join(","), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `readings-${id}-unit${unit[0]}-${mode === "single" ? day : `${from}_${to}`}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-4">
      <h2 className="text-[15px] font-semibold">Readable Parameters</h2>
      <div className="flex flex-wrap items-center gap-2">
        <MultiSelect single options={units?.units.map((u) => ({ value: String(u.unit_id), label: u.name, hint: `#${u.unit_id}` })) ?? []} value={unit} onChange={(v) => v.length && setUnit(v)} placeholder="Inverter" width={190} />
        <MultiSelect options={FIELDS.map((f) => ({ value: f.key, label: f.label, hint: f.unit }))} value={keys} onChange={setKeys} placeholder="Select parameters" max={3} width={200} />
        <Segmented<"single" | "range">
          value={mode}
          onChange={setMode}
          options={[
            { value: "single", label: <><CalendarDays className="size-3.5" /> Single Date</> },
            { value: "range", label: <><CalendarRange className="size-3.5" /> Date Range</> },
          ]}
        />
        {mode === "single" ? (
          <DateInput value={day} onChange={setDay} />
        ) : (
          <DateRange
            from={from}
            to={to}
            onChange={(a, b) => {
              // keep requests bounded: at most 31 days of 15-minute rows
              const maxTo = toDateInput(new Date(a).getTime() + 30 * DAY);
              setFrom(a);
              setTo(b > maxTo ? maxTo : b);
            }}
          />
        )}
        <Button variant="secondary" className="ml-auto" onClick={exportCsv} disabled={!rows.length}>
          <Download className="size-3.5" /> CSV
        </Button>
      </div>
      <p className="text-[12px] text-muted">Tip: You can select up to 3 parameters to view them together in a mixed chart and compare their behaviour.</p>

      {keys.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {keys.map((k, i) => (
            <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-2.5 pr-1.5 text-[12px]">
              <span className="size-2 rounded-full" style={{ background: COLORS[i] }} />
              {META[k]?.label ?? k}
              <button type="button" onClick={() => setKeys(keys.filter((x) => x !== k))} className="rounded-full p-0.5 text-faint hover:bg-canvas hover:text-ink" aria-label={`Remove ${META[k]?.label}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <Card>
        <CardHeader
          title="Mixed Chart"
          actions={
            <span className="text-[12px] text-muted">
              {isLoading ? "Loading…" : data ? `${data.results.length.toLocaleString("en-IN")} readings${data.count > data.results.length ? ` of ${data.count.toLocaleString("en-IN")} (narrow the range)` : ""}` : ""}
            </span>
          }
        />
        {!keys.length ? (
          <div className="grid h-[380px] place-items-center text-muted">Pick at least one parameter to plot.</div>
        ) : data && !rows.length ? (
          <div className="grid h-[380px] place-items-center text-muted">No readings in this period.</div>
        ) : (
          <EChart option={option} height={400} className="px-2 pb-2" notMerge />
        )}
      </Card>
    </div>
  );
}
