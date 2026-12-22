const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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

/** "Oct 14th 2026, 02:35:12 PM" */
export function fmtDateTime(ts: number | null | undefined) {
  if (!ts) return "N/A";
  const d = new Date(ts);
  return `${MONTHS[d.getMonth()]} ${ordinal(d.getDate())} ${d.getFullYear()}, ${time12(d)}`;
}

/** "26/10/2026 09:00:41 PM" */
export function fmtDateTimeNumeric(ts: number) {
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${time12(d)}`;
}

export function fmtDate(ts: number) {
  const d = new Date(ts);
  return `${MONTHS[d.getMonth()]} ${ordinal(d.getDate())} ${d.getFullYear()}`;
}

export function fmtShortDate(ts: number) {
  const d = new Date(ts);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function fmtTime(ts: number) {
  return time12(new Date(ts), false);
}

export function fmtAgo(ts: number | null | undefined, now = Date.now()) {
  if (!ts) return "never";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Splits a power value into number + unit so the unit can be styled separately. */
export function powerParts(w: number | null | undefined, digits = 2): [string, string] {
  if (w == null) return ["N/A", ""];
  const a = Math.abs(w);
  if (a >= 1e6) return [(w / 1e6).toFixed(digits), "MW"];
  if (a >= 1000) return [(w / 1000).toFixed(digits), "kW"];
  return [String(Math.round(w)), "W"];
}

export function fmtPower(w: number | null | undefined, digits = 2) {
  const [v, u] = powerParts(w, digits);
  return u ? `${v} ${u}` : v;
}

export function energyParts(kwh: number | null | undefined): [string, string] {
  if (kwh == null) return ["N/A", ""];
  if (kwh >= 1000) return [(kwh / 1000).toFixed(2), "MWh"];
  return [kwh.toFixed(2), "kWh"];
}

export function fmtEnergy(kwh: number | null | undefined) {
  const [v, u] = energyParts(kwh);
  return u ? `${v} ${u}` : v;
}

/** 7120 -> "7.12k" */
export function fmtCompact(n: number | null | undefined) {
  if (n == null) return "–";
  if (n >= 1e6) return `${+(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `${+(n / 1e3).toFixed(1)}k`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(2)}k`;
  return String(n);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0]?.[1] ?? ""))).toUpperCase();
}

export function toDateInput(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateInput(s: string, endOfDay = false) {
  const [y, m, d] = s.split("-").map(Number);
  return endOfDay ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime() : new Date(y, m - 1, d).getTime();
}

export function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function rssiLabel(rssi: number | null | undefined) {
  if (rssi == null) return { label: "N/A", bars: 0 };
  if (rssi >= -65) return { label: `Excellent (${rssi})`, bars: 4 };
  if (rssi >= -75) return { label: `Good (${rssi})`, bars: 3 };
  if (rssi >= -85) return { label: `Fair (${rssi})`, bars: 2 };
  return { label: `Weak (${rssi})`, bars: 1 };
}
