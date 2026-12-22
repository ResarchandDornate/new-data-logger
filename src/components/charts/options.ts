import { AXIS, TOOLTIP } from "./EChart";
import { fmtDateTime, fmtEnergy, fmtPower, fmtShortDate, fmtTime, toMs } from "@/lib/format";

const AREA = (c: string, a = 0.32) => ({
  color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${c}${Math.round(a * 255).toString(16).padStart(2, "0")}` }, { offset: 1, color: `${c}05` }] },
});

type Pt = [number, number | null];
const isIdle = (v: number | null) => v == null || v <= 0;

/**
 * Drop the night: runs of 0 W (or not-reported) points are removed. The zero right
 * after production stops and the zero right before it starts are kept, so the
 * curve still ramps to the axis at dusk and dawn. A single null between them breaks
 * the line, leaving a gap instead of a flat line of "0 W" dots.
 */
export function trimIdle(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < points.length; i++) {
    const [t, v] = points[i];
    if (!isIdle(v)) {
      out.push([t, v]);
      continue;
    }
    const prevActive = i > 0 && !isIdle(points[i - 1][1]);
    const nextActive = i < points.length - 1 && !isIdle(points[i + 1][1]);
    if (prevActive || nextActive) {
      out.push([t, v == null ? null : 0]);
      // break the line between dusk and the next dawn
      if (prevActive && !nextActive && i < points.length - 1) out.push([t + 1, null]);
    }
  }
  // no leading/trailing break markers
  while (out.length && out[out.length - 1][1] == null) out.pop();
  while (out.length && out[0][1] == null) out.shift();
  return out;
}

/** Power over time (W). Points: [epochMs, watts|null]. Night-time zeros are trimmed. `xMin` pins the axis start. */
export function powerAreaOption(raw: Pt[], color = "#f97316", multiDay = false, xMin?: number) {
  const points = trimIdle(raw);
  return {
    grid: { left: 64, right: 16, top: 16, bottom: 28 },
    tooltip: {
      ...TOOLTIP,
      formatter: (ps: { value: Pt }[]) => {
        const p = ps.find((x) => x.value[1] != null);
        return p ? `${fmtDateTime(p.value[0])}<br/><b>${fmtPower(p.value[1])}</b>` : "";
      },
    },
    xAxis: {
      type: "time",
      ...AXIS,
      min: xMin,
      splitLine: { show: false },
      axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => (multiDay ? fmtShortDate(v) : fmtTime(v).replace(":00 ", " ")) },
    },
    yAxis: { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => fmtPower(v, v >= 1e6 ? 1 : 0) } },
    series: [
      {
        type: "line",
        data: points,
        symbol: "circle",
        symbolSize: 4,
        showSymbol: points.length < 120,
        sampling: "lttb",
        connectNulls: false,
        lineStyle: { width: 2, color },
        itemStyle: { color },
        areaStyle: AREA(color, 0.55),
      },
    ],
  };
}

/** Energy bars. `labels` format the category axis; null values draw a grey stub ("not reported"). */
export function energyBarOption(rows: { time: string | number; kwh: number | null }[], label: (ms: number) => string, color = "#2f9bf0") {
  const peak = Math.max(1, ...rows.map((r) => r.kwh ?? 0));
  return {
    grid: { left: 64, right: 16, top: 16, bottom: 28 },
    tooltip: {
      ...TOOLTIP,
      trigger: "item",
      formatter: (p: { dataIndex: number }) => {
        const r = rows[p.dataIndex];
        return `${label(toMs(r.time) ?? 0)}<br/><b>${r.kwh == null ? "Not reported" : fmtEnergy(r.kwh)}</b>`;
      },
    },
    xAxis: { type: "category", data: rows.map((r) => label(toMs(r.time) ?? 0)), ...AXIS, splitLine: { show: false } },
    yAxis: { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => fmtEnergy(v).replace(".00", "") } },
    series: [
      {
        type: "bar",
        barMaxWidth: 18,
        data: rows.map((r) =>
          r.kwh == null ? { value: peak * 0.03, itemStyle: { color: "#c3c8d2" } } : { value: r.kwh, itemStyle: { color, borderRadius: [3, 3, 0, 0] } },
        ),
      },
    ],
  };
}
