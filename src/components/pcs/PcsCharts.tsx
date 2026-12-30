"use client";

import { useMemo, useState } from "react";
import { Card, CardHeader, ErrorBanner, Segmented, Skeleton } from "@/components/ui/primitives";
import { EChart } from "@/components/charts/EChart";
import { pcsTrendOption } from "@/components/charts/options";
import { num, toMs } from "@/lib/format";
import type { PcsReading } from "@/lib/types";
import { usePcsSeries, type PcsRange } from "./data";

// Loaded lazily (next/dynamic) by the PCS tab: ECharts and the series request only start once
// this section mounts.

const R = "#e11d48";
const Y = "#eab308";
const B = "#1d6fe0";
const CHARTS: { title: string; unit: string; digits: number; signed?: boolean; series: { key: string; name: string; color: string }[] }[] = [
  {
    title: "Active power · + discharge / − charge",
    unit: "kW",
    digits: 1,
    signed: true,
    series: [
      { key: "POW", name: "Total", color: "#f2603f" },
      { key: "POWR", name: "R", color: R },
      { key: "POWY", name: "Y", color: Y },
      { key: "POWB", name: "B", color: B },
    ],
  },
  {
    title: "Battery & DC power",
    unit: "kW",
    digits: 1,
    signed: true,
    series: [{ key: "DCKW", name: "DC power", color: "#7c3aed" }],
  },
  { title: "Line voltage", unit: "V", digits: 1, series: [{ key: "VRY", name: "RY", color: R }, { key: "VYB", name: "YB", color: Y }, { key: "VBR", name: "BR", color: B }] },
  { title: "Phase current", unit: "A", digits: 1, series: [{ key: "IR", name: "R", color: R }, { key: "IY", name: "Y", color: Y }, { key: "IB", name: "B", color: B }] },
  { title: "Battery & DC bus voltage", unit: "V", digits: 1, series: [{ key: "VBAT", name: "Battery", color: "#16a34a" }, { key: "VBUS", name: "Bus", color: "#0d9488" }, { key: "VBUSP", name: "Bus +", color: "#38bdf8" }, { key: "VBUSN", name: "Bus −", color: "#ec4899" }] },
  { title: "Battery & DC current · + discharge / − charge", unit: "A", digits: 1, signed: true, series: [{ key: "IBAT", name: "Battery", color: "#16a34a" }, { key: "IDC", name: "Total DC", color: "#0d9488" }] },
  { title: "Temperatures", unit: "°C", digits: 1, series: [{ key: "TIGBT", name: "IGBT", color: "#f97316" }, { key: "TAMB", name: "Ambient", color: "#38bdf8" }, { key: "TIND", name: "Inductor", color: "#7c3aed" }] },
  { title: "Grid frequency", unit: "Hz", digits: 2, series: [{ key: "FRQ", name: "Frequency", color: "#1d6fe0" }] },
];

export default function PcsCharts({ id, pcsId }: { id: number; pcsId: number }) {
  const [range, setRange] = useState<PcsRange>("24h");
  const { data, error, isLoading, mutate } = usePcsSeries(id, pcsId, range);

  // One pass over the series per (response, unit): oldest first, every chart's points at once.
  // Keyed on the response + pcs id, so a re-render without new data rebuilds nothing.
  const options = useMemo(() => {
    const rows: PcsReading[] = (data?.series ?? []).filter((r) => r.pcs_id === pcsId).reverse();
    const times = rows.map((r) => toMs(r.timestamp) ?? 0);
    return CHARTS.map((c) => {
      const series = c.series.map((s) => ({ ...s, data: rows.map((r, i) => [times[i], num(r.values?.[s.key])] as [number, number | null]) })).filter((s) => s.data.some(([, x]) => x != null));
      return { ...c, empty: series.length === 0, option: pcsTrendOption(series, c.unit, c.digits, c.signed) };
    });
  }, [data, pcsId]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold">Trends</h3>
        <span className="text-[12px] text-muted">{data ? `${data.series.length.toLocaleString("en-IN")} readings · logger clock` : ""}</span>
        <div className="ml-auto">
          <Segmented<PcsRange>
            value={range}
            onChange={setRange}
            options={[
              { value: "24h", label: "24 h" },
              { value: "3d", label: "3 d" },
              { value: "7d", label: "7 d" },
              { value: "30d", label: "30 d" },
            ]}
          />
        </div>
      </div>
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {options.map((c) => (
          <Card key={c.title}>
            <CardHeader title={`${c.title} (${c.unit})`} />
            {isLoading && !data ? (
              <div className="px-4 pb-4">
                <Skeleton className="h-[220px] w-full" />
              </div>
            ) : c.empty ? (
              <div className="grid h-[240px] place-items-center text-[12.5px] text-muted">Not reported in this window</div>
            ) : (
              <EChart option={c.option} height={240} className="px-2 pb-2" notMerge />
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
