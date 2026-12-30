import { AXIS, TOOLTIP } from "./EChart";
import { fmtDateTime, fmtEnergy, fmtPower, fmtShortDate, fmtTime, toMs } from "@/lib/format";

const AREA = (c: string, a = 0.32) => ({
  color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${c}${Math.round(a * 255).toString(16).padStart(2, "0")}` }, { offset: 1, color: `${c}05` }] },
});

type Pt = [number, number | null];
const noOutput = (v: number | null) => v == null || v <= 0;

/**
 * Drop the night: runs of idle points (0 W / not reported) are removed. The idle
 * point right after activity stops and the one right before it starts are kept, so
 * the curve still ramps to the axis at dusk and dawn.
 */
export function trimIdle(points: Pt[], isIdle: (v: number | null) => boolean = noOutput): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < points.length; i++) {
    const [t, v] = points[i];
    if (!isIdle(v)) {
      out.push([t, v]);
      continue;
    }
    const prevActive = i > 0 && !isIdle(points[i - 1][1]);
    const nextActive = i < points.length - 1 && !isIdle(points[i + 1][1]);
    if (prevActive || nextActive) out.push([t, v == null ? null : 0]);
  }
  return out;
}

const dayKey = (ms: number) => new Date(ms).toDateString();

/**
 * Category x-axis with one slot per reading, so idle nights and data gaps take no
 * space and consecutive days join. Returns the axis plus a dashed markLine at the
 * start of each new day; multi-day views label each date in the middle of its day.
 */
function readingsAxis(times: number[], multiDay: boolean) {
  const cats = times.map(String);
  const days: [number, number][] = [];
  times.forEach((t, i) => {
    if (i === 0 || dayKey(t) !== dayKey(times[i - 1])) days.push([i, i]);
    else days[days.length - 1][1] = i;
  });
  const dayMids = new Set(days.map(([a, b]) => Math.floor((a + b) / 2)));
  const boundaries = days.slice(1).map(([a]) => cats[a]);
  return {
    xAxis: {
      type: "category",
      data: cats,
      boundaryGap: false,
      ...AXIS,
      splitLine: { show: false },
      axisLabel: {
        ...AXIS.axisLabel,
        interval: multiDay ? (i: number) => dayMids.has(i) : "auto",
        formatter: (v: string) => (multiDay ? fmtShortDate(Number(v)) : fmtTime(Number(v)).replace(":00 ", " ")),
      },
    },
    dayMarks: boundaries.length
      ? { symbol: "none", silent: true, label: { show: false }, lineStyle: { color: "#c3c8d2", type: "dashed", width: 1 }, data: boundaries.map((c) => ({ xAxis: c })) }
      : undefined,
  };
}

const POWER_Y = { type: "value", ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v: number) => fmtPower(v, v >= 1e6 ? 1 : 0) } };

/** Power over time (W). Points: [epochMs, watts|null]. Night-time zeros and gaps are removed. */
export function powerAreaOption(raw: Pt[], color = "#f97316", multiDay = false) {
  const points = trimIdle(raw);
  const times = points.map((p) => p[0]);
  const { xAxis, dayMarks } = readingsAxis(times, multiDay);
  return {
    grid: { left: 64, right: 16, top: 16, bottom: 28 },
    tooltip: {
      ...TOOLTIP,
      formatter: (ps: { dataIndex: number; value: number | null }[]) => {
        const p = ps[0];
        return p && p.value != null ? `${fmtDateTime(times[p.dataIndex])}<br/><b>${fmtPower(p.value)}</b>` : "";
      },
    },
    xAxis,
    yAxis: POWER_Y,
    series: [
      {
        type: "line",
        data: points.map((p) => p[1]),
        symbol: "circle",
        symbolSize: 4,
        showSymbol: false,
        smooth: 0.35,
        smoothMonotone: "x",
        sampling: "lttb",
        connectNulls: false,
        lineStyle: { width: 2, color },
        itemStyle: { color },
        areaStyle: AREA(color, 0.55),
        markLine: dayMarks,
      },
    ],
  };
}

const EXPORT = "#16a34a";
const IMPORT = "#f97316";

/**
 * Energy meter: the backend signs power as negative = exporting. Drawing that raw
 * puts a solar plant's export upside down, so Export and Import are plotted as two
 * positive curves instead. Idle stretches (0 W both ways) are removed like the night
 * in the generation charts.
 */
export function meterOption(raw: Pt[], multiDay = false) {
  const points = trimIdle(raw, (v) => v == null || v === 0);
  const times = points.map((p) => p[0]);
  const { xAxis, dayMarks } = readingsAxis(times, multiDay);
  const line = (name: string, color: string, data: (number | null)[], marks?: unknown) => ({
    type: "line",
    name,
    data,
    showSymbol: false,
    smooth: 0.35,
    smoothMonotone: "x",
    sampling: "lttb",
    connectNulls: false,
    lineStyle: { width: 2, color },
    itemStyle: { color },
    areaStyle: AREA(color, 0.45),
    markLine: marks,
  });
  return {
    grid: { left: 64, right: 16, top: 34, bottom: 28 },
    legend: { top: 0, right: 8, icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: "#4b5563", fontSize: 12 } },
    tooltip: {
      ...TOOLTIP,
      formatter: (ps: { dataIndex: number }[]) => {
        if (!ps.length) return "";
        const v = points[ps[0].dataIndex][1];
        const what = v == null ? "Not reported" : v < 0 ? `Exporting <b>${fmtPower(-v)}</b>` : v > 0 ? `Importing <b>${fmtPower(v)}</b>` : "No power flow";
        return `${fmtDateTime(times[ps[0].dataIndex])}<br/>${what}`;
      },
    },
    xAxis,
    yAxis: POWER_Y,
    series: [
      line("Export to grid", EXPORT, points.map(([, v]) => (v == null ? null : v < 0 ? -v : 0)), dayMarks),
      line("Import from grid", IMPORT, points.map(([, v]) => (v == null ? null : v > 0 ? v : 0))),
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

/**
 * Battery PCS trend: several lines of ONE unit on a real time axis (a PCS works day and night,
 * so nothing is trimmed). Points are [epochMs, value|null]; null breaks the line ("not read").
 * `signed` adds the + discharge / − charge word to tooltip values.
 */
export function pcsTrendOption(series: { name: string; color: string; data: Pt[] }[], unit: string, digits = 1, signed = false) {
  const fmt = (x: number | null) => {
    if (x == null) return "—";
    const s = `${Math.abs(x).toLocaleString("en-IN", { maximumFractionDigits: digits })} ${unit}`;
    if (!signed) return `${x.toLocaleString("en-IN", { maximumFractionDigits: digits })} ${unit}`;
    return x > 0 ? `${s} discharge` : x < 0 ? `${s} charge` : `${s} idle`;
  };
  return {
    grid: { left: 56, right: 16, top: series.length > 1 ? 34 : 16, bottom: 28 },
    legend: series.length > 1 ? { top: 0, right: 8, icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: "#4b5563", fontSize: 12 } } : undefined,
    tooltip: {
      ...TOOLTIP,
      formatter: (ps: { seriesName: string; color: string; value: Pt }[]) => {
        if (!ps.length) return "";
        const rows = ps.map((p) => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px"></span>${p.seriesName} <b>${fmt(p.value[1])}</b>`);
        return `${fmtDateTime(ps[0].value[0])}<br/>${rows.join("<br/>")}`;
      },
    },
    xAxis: { type: "time", ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, hideOverlap: true } },
    yAxis: { type: "value", scale: !signed, ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (x: number) => `${x.toLocaleString("en-IN", { maximumFractionDigits: 1 })}` } },
    series: series.map((s) => ({
      type: "line",
      name: s.name,
      data: s.data,
      showSymbol: false,
      smooth: 0.35,
      smoothMonotone: "x",
      sampling: "lttb",
      connectNulls: false,
      lineStyle: { width: series.length > 1 ? 1.6 : 2, color: s.color },
      itemStyle: { color: s.color },
      markLine: signed ? { symbol: "none", silent: true, label: { show: false }, lineStyle: { color: "#c3c8d2", type: "dashed", width: 1 }, data: [{ yAxis: 0 }] } : undefined,
    })),
  };
}
