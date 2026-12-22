import { AXIS, TOOLTIP } from "./EChart";
import { fmtDateTime, fmtEnergy, fmtPower, fmtShortDate, fmtTime, toMs } from "@/lib/format";

const AREA = (c: string, a = 0.32) => ({
  color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${c}${Math.round(a * 255).toString(16).padStart(2, "0")}` }, { offset: 1, color: `${c}05` }] },
});

/** Power over time (W). Points: [epochMs, watts|null]. */
export function powerAreaOption(points: [number, number | null][], color = "#f97316", multiDay = false) {
  return {
    grid: { left: 64, right: 16, top: 16, bottom: 28 },
    tooltip: {
      ...TOOLTIP,
      formatter: (ps: { value: [number, number | null] }[]) => (ps.length ? `${fmtDateTime(ps[0].value[0])}<br/><b>${fmtPower(ps[0].value[1])}</b>` : ""),
    },
    xAxis: {
      type: "time",
      ...AXIS,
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
