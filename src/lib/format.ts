import type { Dec } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DASH = "—";

type Ts = string | number | null | undefined;

/** ISO string (any offset) or epoch ms -> epoch ms. */
export function toMs(ts: Ts): number | null {
  if (ts == null || ts === "") return null;
  if (typeof ts === "number") return ts;
  const t = Date.parse(ts);
  return Number.isNaN(t) ? null : t;
}

/** Decimal strings ("7623.00") -> number. null / "" stay null ("not reported", not 0). */
export function num(v: Dec | undefined | unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function time12(d: Date, seconds = true) {
  let h = d.getHours();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${pad(h)}:${pad(d.getMinutes())}${seconds ? ":" + pad(d.getSeconds()) : ""} ${ap}`;
}

/** "Oct 14th 2026, 02:35:12 PM" in the viewer's local time zone. */
export function fmtDateTime(ts: Ts) {
  const ms = toMs(ts);
  if (ms == null) return DASH;
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${ordinal(d.getDate())} ${d.getFullYear()}, ${time12(d)}`;
}

/** "26/10/2026 09:00:41 PM" */
export function fmtDateTimeNumeric(ts: Ts) {
  const ms = toMs(ts);
  if (ms == null) return DASH;
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${time12(d)}`;
}

export function fmtDate(ts: Ts) {
  const ms = toMs(ts);
  if (ms == null) return DASH;
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${ordinal(d.getDate())} ${d.getFullYear()}`;
}

export function fmtShortDate(ts: Ts) {
  const ms = toMs(ts);
  if (ms == null) return DASH;
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function fmtMonth(ts: Ts) {
  const ms = toMs(ts);
  if (ms == null) return DASH;
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtTime(ts: Ts) {
  const ms = toMs(ts);
  return ms == null ? DASH : time12(new Date(ms), false);
}

export function fmtAgo(ts: Ts, now = Date.now()) {
  const ms = toMs(ts);
  if (ms == null) return "never";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Power split into value + unit so the unit can be styled. null -> "—". */
export function powerParts(w: Dec | undefined, digits = 2): [string, string] {
  const v = num(w);
  if (v == null) return [DASH, ""];
  const a = Math.abs(v);
  if (a >= 1e6) return [(v / 1e6).toFixed(digits), "MW"];
  if (a >= 1000) return [(v / 1000).toFixed(digits), "kW"];
  return [String(Math.round(v)), "W"];
}

export function fmtPower(w: Dec | undefined, digits = 2) {
  const [v, u] = powerParts(w, digits);
  return u ? `${v} ${u}` : v;
}

export function energyParts(kwh: Dec | undefined): [string, string] {
  const v = num(kwh);
  if (v == null) return [DASH, ""];
  if (Math.abs(v) >= 1e6) return [(v / 1e6).toFixed(2), "GWh"];
  if (Math.abs(v) >= 1000) return [(v / 1000).toFixed(2), "MWh"];
  return [v.toFixed(2), "kWh"];
}

export function fmtEnergy(kwh: Dec | undefined) {
  const [v, u] = energyParts(kwh);
  return u ? `${v} ${u}` : v;
}

/** Number with unit, "—" when not reported. */
export function fmtNum(v: Dec | undefined | unknown, digits = 2, unit = "") {
  const n = num(v);
  if (n == null) return DASH;
  return `${n.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: 0 })}${unit ? " " + unit : ""}`;
}

/** 7120 -> "7.12k" */
export function fmtCompact(n: number | null | undefined) {
  if (n == null) return DASH;
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${+(n / 1e3).toFixed(1)}k`;
  if (a >= 1e3) return `${+(n / 1e3).toFixed(2)}k`;
  return String(Math.round(n * 100) / 100);
}

export function fmtBytes(b: number) {
  if (b >= 1 << 20) return `${(b / (1 << 20)).toFixed(2)} MB`;
  if (b >= 1 << 10) return `${(b / (1 << 10)).toFixed(1)} KB`;
  return `${b} B`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? ""))).toUpperCase();
}

export function toDateInput(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
