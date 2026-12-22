"use client";

import { useEffect, useMemo, useRef } from "react";
import { usePrefs } from "@/lib/preferences";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, MarkPointComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkPointComponent, MarkLineComponent, CanvasRenderer]);

/** Light-theme chart chrome -> dark equivalents (canvas can't read CSS variables). */
const DARK_SWAP: Record<string, string> = {
  "#e7e9f0": "#2f3440", // axis lines, tooltip border
  "#eef0f5": "#262a33", // split lines
  "#fff": "#1f232b", // tooltip background
  "#1d2330": "#e6e8ee", // tooltip text
  "#4b5563": "#b5bcc8", // legend text
  "#c3c8d2": "#4a505c", // "not reported" stubs, day separators
};

/** Deep-copy an option swapping chrome colours. Numeric data arrays are passed through untouched. */
function toDark(v: unknown): unknown {
  if (typeof v === "string") return DARK_SWAP[v.toLowerCase()] ?? v;
  if (Array.isArray(v)) {
    const first = v[0];
    if (typeof first === "number" || first === null || Array.isArray(first)) return v; // series data
    return v.map(toDark);
  }
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = toDark(x);
    return out;
  }
  return v;
}

/** Thin ECharts wrapper: canvas renderer, auto-resize, cheap incremental updates, follows the theme. */
export function EChart({ option, height = 300, className, notMerge = false }: { option: EChartsCoreOption; height?: number; className?: string; notMerge?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const dark = usePrefs((s) => s.resolvedTheme === "dark");

  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current, undefined, { renderer: "canvas" });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, []);

  const themed = useMemo(() => (dark ? (toDark(option) as EChartsCoreOption) : option), [option, dark]);
  const lastDark = useRef(dark);
  useEffect(() => {
    // a theme switch must replace every colour, not merge into the old ones
    const switched = lastDark.current !== dark;
    lastDark.current = dark;
    chart.current?.setOption(themed, { notMerge: notMerge || switched, lazyUpdate: true });
  }, [themed, notMerge, dark]);

  return <div ref={el} className={className} style={{ height, width: "100%" }} />;
}

export const AXIS = {
  axisLine: { lineStyle: { color: "#e7e9f0" } },
  axisTick: { show: false },
  axisLabel: { color: "#8a91a0", fontSize: 11 },
  splitLine: { lineStyle: { color: "#eef0f5", type: "dashed" as const } },
};

export const TOOLTIP = {
  trigger: "axis" as const,
  backgroundColor: "#fff",
  borderColor: "#e7e9f0",
  borderWidth: 1,
  padding: [8, 10],
  textStyle: { color: "#1d2330", fontSize: 12 },
  extraCssText: "box-shadow:0 8px 24px -6px rgba(16,24,40,.18);border-radius:8px;",
};
