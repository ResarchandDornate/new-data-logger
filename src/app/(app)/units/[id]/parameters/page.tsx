"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { CalendarDays, CalendarRange, X } from "lucide-react";
import { Card, CardHeader, Segmented } from "@/components/ui/primitives";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { DateInput, DateRange } from "@/components/ui/DateRange";
import { EChart, AXIS, TOOLTIP } from "@/components/charts/EChart";
import { qs, useApi } from "@/lib/api";
import { fmtDateTime, fmtShortDate, fmtTime, fromDateInput, toDateInput } from "@/lib/format";
import type { HistoryResponse } from "@/lib/types";
import { useTelemetry, useUnit, useUnitModel } from "../useUnit";

const COLORS = ["#2f8cf0", "#22a447", "#f97316"];
const DAY = 86_400_000;

export default function ParametersPage() {
  const { id } = useParams<{ id: string }>();
  const { data: unit } = useUnit(id);
  const { data: model } = useUnitModel(unit?.modelId);
  const tele = useTelemetry(id);

  const [keys, setKeys] = useState<string[]>([]);
  const [mode, setMode] = useState<"single" | "range">("single");
  const [day, setDay] = useState(toDateInput(Date.now()));
  const [from, setFrom] = useState(toDateInput(Date.now() - 6 * DAY));
  const [to, setTo] = useState(toDateInput(Date.now()));

  // sensible default selection once the model is known
  useEffect(() => {
    if (!model || keys.length) return;
    const pref = model.readable.some((p) => p.key === "battery-current") ? ["battery-current", "pv1-voltage", "total-pv-power"] : ["pv1-voltage", "grid-voltage", "total-pv-power"];
    setKeys(pref);
  }, [model, keys.length]);

  const params = model?.readable ?? [];
  const meta = (k: string) => params.find((p) => p.key === k);
  const range = mode === "single" ? [fromDateInput(day), fromDateInput(day, true)] : [fromDateInput(from), fromDateInput(to, true)];
  const { data, isLoading } = useApi<HistoryResponse>(keys.length ? `/api/units/${id}/history${qs({ keys, from: range[0], to: range[1] })}` : null);

  const option = useMemo(() => {
    const units = [...new Set(keys.map((k) => meta(k)?.unit ?? ""))];
    const multiDay = range[1] - range[0] > 1.5 * DAY;
    return {
      color: COLORS,
      grid: { left: 56, right: 24 + Math.max(0, units.length - 1) * 56, top: 24, bottom: 56 },
      tooltip: {
        ...TOOLTIP,
        valueFormatter: undefined,
        formatter: (ps: { seriesName: string; value: [number, number | null]; color: string; seriesIndex: number }[]) => {
          if (!ps.length) return "";
          const head = `<div style="margin-bottom:4px;color:#6b7280">${fmtDateTime(ps[0].value[0])}</div>`;
          return (
            head +
            ps
              .map((p) => {
                const m = meta(keys[p.seriesIndex]);
                return `<div style="display:flex;gap:8px;align-items:center"><span style="width:8px;height:8px;border-radius:9px;background:${p.color}"></span>${p.seriesName}<b style="margin-left:auto;padding-left:12px">${p.value[1] ?? "–"} ${m?.unit ?? ""}</b></div>`;
              })
              .join("")
          );
        },
      },
      legend: { bottom: 0, icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: "#4b5563", fontSize: 12 } },
      dataZoom: multiDay ? [{ type: "inside" }] : [],
      xAxis: {
        type: "time",
        ...AXIS,
        splitLine: { show: false },
        axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => (multiDay ? fmtShortDate(v) : `${fmtShortDate(v)}, ${fmtTime(v).replace(":00", "")}`) },
      },
      yAxis: units.map((u, i) => ({
        type: "value",
        name: u,
        nameTextStyle: { color: "#8a91a0", fontSize: 11 },
        position: i === 0 ? "left" : "right",
        offset: i > 1 ? (i - 1) * 56 : 0,
        ...AXIS,
        splitLine: i === 0 ? AXIS.splitLine : { show: false },
        axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => v.toFixed(1) },
      })),
      series: keys.map((k, i) => ({
        type: "line",
        name: `${meta(k)?.name ?? k} (${meta(k)?.unit ?? ""})`,
        yAxisIndex: units.indexOf(meta(k)?.unit ?? ""),
        data: data?.keys.includes(k) ? data.points.map((p) => [p[0], p[1 + data.keys.indexOf(k)]]) : [],
        symbol: "circle",
        symbolSize: 4,
        showSymbol: (data?.points.length ?? 0) < 250,
        sampling: "lttb",
        connectNulls: false,
        lineStyle: { width: 1.8 },
        areaStyle: { opacity: 0.12 },
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, keys, params, range[0], range[1]]);

  return (
    <div className="space-y-4">
      <h2 className="text-[15px] font-semibold">Readable Parameters</h2>

      <div className="flex flex-wrap items-center gap-2">
        <MultiSelect
          options={params.map((p) => ({ value: p.key, label: p.name, hint: p.unit }))}
          value={keys}
          onChange={setKeys}
          placeholder="Select parameters"
          max={3}
          width={210}
        />
        <Segmented<"single" | "range">
          value={mode}
          onChange={setMode}
          options={[
            { value: "single", label: <><CalendarDays className="size-3.5" /> Single Date</> },
            { value: "range", label: <><CalendarRange className="size-3.5" /> Date Range</> },
          ]}
        />
        {mode === "single" ? <DateInput value={day} onChange={setDay} /> : <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} />}
      </div>
      <p className="text-[12px] text-muted">Tip: You can select up to 3 parameters to view them together in a mixed chart and compare their behaviour.</p>

      {keys.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {keys.map((k, i) => (
            <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white py-1 pl-2.5 pr-1.5 text-[12px]">
              <span className="size-2 rounded-full" style={{ background: COLORS[i] }} />
              {meta(k)?.name ?? k}
              {tele?.values[k] != null && (
                <span className="tnum text-muted">
                  · {tele.values[k]} {meta(k)?.unit}
                </span>
              )}
              <button type="button" onClick={() => setKeys(keys.filter((x) => x !== k))} className="rounded-full p-0.5 text-faint hover:bg-canvas hover:text-ink" aria-label={`Remove ${meta(k)?.name}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Mixed Chart" actions={isLoading && <span className="text-[12px] text-muted">Loading…</span>} />
        {keys.length === 0 ? (
          <div className="grid h-[380px] place-items-center text-muted">Pick at least one parameter to plot.</div>
        ) : data && !data.points.length ? (
          <div className="grid h-[380px] place-items-center text-muted">No readings in this period.</div>
        ) : (
          <EChart option={option} height={400} className="px-2 pb-2" notMerge />
        )}
      </Card>

      <Card>
        <CardHeader title="Latest Readings" actions={<span className="text-[12px] text-muted">{tele ? `as of ${fmtDateTime(tele.ts)}` : ""}</span>} />
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-lg border-t border-line bg-line sm:grid-cols-3 lg:grid-cols-4">
          {params.map((p) => (
            <div key={p.key} className="bg-white px-4 py-3">
              <div className="text-[11.5px] text-muted">{p.name}</div>
              <div className="tnum mt-0.5 text-[15px] font-semibold">
                {tele?.values[p.key] ?? "–"} <span className="text-[12px] font-medium text-muted">{p.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
