"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, MarkPointComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkPointComponent, MarkLineComponent, CanvasRenderer]);

/** Thin ECharts wrapper: canvas renderer, auto-resize, cheap incremental updates. */
export function EChart({ option, height = 300, className, notMerge = false }: { option: EChartsCoreOption; height?: number; className?: string; notMerge?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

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

  useEffect(() => {
    chart.current?.setOption(option, { notMerge, lazyUpdate: true });
  }, [option, notMerge]);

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
