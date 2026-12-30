// Everything the PCS screens need to turn a raw `ornate-pcs-1` value into words.
//
// Kept apart from status.ts / unitPresence.ts on purpose: the inverter rules there treat
// 0 W as "not generating" and count a unit online only while it produces, but a PCS that is
// CHARGING reports negative power. Nothing here is shared with the PV path.
//
// Units: PCS values are already kW / kvar / kVA / V / A (see PcsValues in types.ts).
// fmtPower() expects watts, so never hand it a PCS value: use fmtNum(v, digits, "kW").

import { DASH, fmtNum, num, toMs } from "./format";
import { graceMinutes } from "./status";
import type { Tone } from "@/components/ui/colors";
import type { Device, DeviceStatus, PcsActiveFault, PcsFleetRow, PcsUnit } from "./types";
import { PCS_FAULT_GROUPS, PCS_FAULT_TABLE, PCS_RESET_TODO, type PcsResetClass } from "./pcsFaults";

// ------------------------------------------------------------------ operating state (IST / STATE)

/** IST is the firmware's four-way summary of 0x605C + 0x6057. */
export const IST: Record<number, { label: string; tone: Tone }> = {
  0: { label: "Stopped", tone: "gray" },
  1: { label: "Running", tone: "green" },
  2: { label: "Fault", tone: "red" },
  3: { label: "Other", tone: "amber" },
};

/** "RUNNING_GRID" -> "Running grid". */
export function humanize(name: unknown): string | null {
  if (typeof name !== "string" || !name.trim()) return null;
  const w = name.trim().toLowerCase().replace(/_+/g, " ");
  return w.charAt(0).toUpperCase() + w.slice(1);
}

function toneFromName(name: unknown): Tone {
  const u = String(name ?? "").toUpperCase();
  if (u.includes("FAULT")) return "red";
  if (u.includes("RUN")) return "green";
  if (u.includes("STOP")) return "gray";
  return "amber";
}

/**
 * Label + tone of the PCS operating state. IST decides the colour, the STATE name (when sent)
 * gives the more specific label. With neither it is a dash, never "Stopped": an unread state
 * and a stopped PCS are different things.
 */
export function pcsState(ist: unknown, state: unknown): { label: string; tone: Tone; raw: string | null } {
  const code = num(ist);
  const meta = code != null ? IST[code] : undefined;
  const named = humanize(state);
  if (!meta && !named) return { label: DASH, tone: "gray", raw: null };
  return {
    label: named ?? meta?.label ?? `IST ${code}`,
    tone: meta?.tone ?? toneFromName(state),
    raw: typeof state === "string" && state ? state : code != null ? `IST ${code}` : null,
  };
}

// ------------------------------------------------------------------ register decoders (PCS_REGISTER_MAP)

const pick = (table: Record<number, string>, v: unknown) => {
  const n = num(v);
  if (n == null) return DASH;
  return table[n] ?? `Unknown (${n})`;
};
const bitsSet = (n: number) => Array.from({ length: 16 }, (_, b) => b).filter((b) => (n >> b) & 1);

/** 0x605C grid-connection state (newer PCS software only). */
export const GRIDSTATE: Record<number, string> = { 0: "Stopped", 1: "Starting", 2: "Standby", 3: "Off-grid", 4: "Grid-connected", 5: "Fault", 6: "Commissioning" };
export const decodeGridState = (v: unknown) => pick(GRIDSTATE, v);

/** 0x6057 operating status bits: 0 stopped; bit0+bit1 starting, bit2 standby, bit3 off-grid / DC source, bit8 grid-connected, bit6 fault. */
export function decodeOpStatus(v: unknown): string {
  const n = num(v);
  if (n == null) return DASH;
  if (n === 0) return "Stopped";
  const out: string[] = [];
  const known = new Set<number>();
  if ((n & 0b11) === 0b11) {
    out.push("Starting");
    known.add(0).add(1);
  }
  const names: Record<number, string> = { 2: "Standby", 3: "Off-grid / DC voltage source", 6: "Fault", 8: "Grid-connected" };
  for (const b of bitsSet(n)) {
    if (known.has(b)) continue;
    out.push(names[b] ?? `bit ${b}`);
  }
  return out.join(", ");
}

/** 0x021A STS grid status: bits 0-1 1 normal / 3 abnormal; bit2 synchronized; bit3 non-standard mode; bit4 bypass SCR fault. */
export function decodeStsGrid(v: unknown): { text: string; bad: boolean } {
  const n = num(v);
  if (n == null) return { text: DASH, bad: false };
  const grid = n & 0b11;
  const parts = [grid === 1 ? "Grid normal" : grid === 3 ? "Grid abnormal" : `Grid state ${grid}`, n & 4 ? "synchronized" : "not synchronized"];
  if (n & 8) parts.push("non-standard mode");
  if (n & 16) parts.push("bypass SCR fault");
  const extra = bitsSet(n).filter((b) => b > 4);
  if (extra.length) parts.push(extra.map((b) => `bit ${b}`).join(", "));
  return { text: parts.join(", "), bad: grid === 3 || Boolean(n & 16) };
}

export const decodeStsOn = (v: unknown) => pick({ 0: "Off", 1: "On" }, v);
export const decodeRunCmd = (v: unknown) => pick({ 0: "Stop", 1: "Start" }, v);
export const decodeMode = (v: unknown) => pick({ 0: "DC voltage source", 1: "AC current source" }, v);
export const decodePhaseSeq = (v: unknown) => pick({ 0: "Positive", 1: "Negative" }, v);
export const decodeDerateFlag = (v: unknown) => pick({ 0: "None", 1: "IGBT temperature", 2: "Ambient temperature", 3: "IGBT and ambient temperature" }, v);
export const decodeWiring = (v: unknown) => pick({ 0: "Three-phase four-wire", 1: "Three-phase three-wire" }, v);
export const decodeOffGridMode = (v: unknown) => pick({ 0: "Grid-connected", 1: "Off-grid" }, v);
export const onOff = (v: unknown) => pick({ 0: "Off", 1: "On" }, v);
export const yesNo = (v: unknown) => (v === true ? "Yes" : v === false ? "No" : DASH);

/** 256 -> "0x0100" */
export function hexWord(v: unknown) {
  const n = num(v);
  return n == null ? DASH : `0x${(n >>> 0).toString(16).toUpperCase().padStart(4, "0")}`;
}

// ------------------------------------------------------------------ signed power / current

/**
 * The protocol signs power and battery / DC current as + discharge, − charge.
 * A bare "−30 kW" invites the wrong reading, so screens show the absolute value plus the word.
 */
export function flow(v: unknown): { abs: number | null; word: "discharge" | "charge" | "idle" | null; tone: Tone } {
  const n = num(v);
  if (n == null) return { abs: null, word: null, tone: "gray" };
  if (n > 0) return { abs: n, word: "discharge", tone: "orange" };
  if (n < 0) return { abs: -n, word: "charge", tone: "green" };
  return { abs: 0, word: "idle", tone: "gray" };
}

/** "30 kW discharge" / "12.5 A charge" / "0 kW idle" / "—" */
export function fmtFlow(v: unknown, unit = "kW", digits = 2) {
  const f = flow(v);
  return f.abs == null ? DASH : `${fmtNum(f.abs, digits, unit)} ${f.word}`;
}

// ------------------------------------------------------------------ connection status

export interface PcsConn {
  status: DeviceStatus;
  label: string;
  reason: string;
}

type LinkDevice = Pick<Device, "link_state" | "link_state_since" | "last_heard_at"> | null | undefined;
type ConnRow = Pick<PcsFleetRow, "logger_state" | "logger_last_seen_at" | "last_received_at" | "last_reading_at" | "online_grace_minutes"> & { pcs_link?: string | null };

/**
 * True when the broker delivered the logger's Last Will AFTER the newest thing it sent
 * (data or a status heartbeat). The inverter rule keeps a logger online for the grace window
 * after a will, but a PCS logger with a will newer than its last word is gone: show it offline
 * at once instead of 25 minutes of "live" over a frozen reading.
 */
export function lastWillOffline(device: LinkDevice, row?: Pick<ConnRow, "logger_last_seen_at" | "last_received_at"> | null, socketHeardAt?: number | null): boolean {
  if (!device || device.link_state !== "offline") return false;
  const will = toMs(device.link_state_since);
  if (will == null) return false;
  const last = Math.max(toMs(device.last_heard_at) ?? 0, socketHeardAt ?? 0, toMs(row?.logger_last_seen_at) ?? 0, toMs(row?.last_received_at) ?? 0);
  return will > last;
}

/**
 * One status from three signals:
 *   logger_state      the datalogger's MQTT session (backend online rule + status heartbeat)
 *   pcs_link          whether the PCS answers the logger over Modbus
 *   last_received_at  when the latest reading ARRIVED at the server
 * Freshness is judged on ARRIVAL, never on last_reading_at (the logger's clock, which can run
 * hours off). "Logger up, PCS silent" is "stale" (No PCS data): the fault is on the Ethernet /
 * RS485 side to the PCS, not at the logger. units_configured / units_answering are inverter
 * fields and are ignored here.
 */
export function pcsConnection(row: ConnRow | null | undefined, link: string | null | undefined, device: LinkDevice, now: number, socketHeardAt?: number | null): PcsConn {
  if (!row) return { status: "offline", label: "Unknown", reason: "No status received yet" };
  if (lastWillOffline(device, row, socketHeardAt))
    return { status: "offline", label: "Offline", reason: `Logger disconnected (broker Last Will at ${new Date(toMs(device!.link_state_since)!).toLocaleString()})` };
  const windowMs = graceMinutes(row.online_grace_minutes) * 60_000;
  const arrived = toMs(row.last_received_at !== undefined ? row.last_received_at : row.last_reading_at);
  const fresh = arrived != null && now - arrived < windowMs;
  const l = link ? String(link).toUpperCase() : null;
  const linkUp = l == null || l === "ONLINE";
  const seen = toMs(row.logger_last_seen_at);
  const loggerUp = row.logger_state === "online" || (row.logger_state !== "offline" && seen != null && now - seen < windowMs);
  if (fresh && linkUp) return { status: "live", label: "Live", reason: "PCS readings arriving" };
  if (loggerUp) return { status: "stale", label: "No PCS data", reason: l && l !== "ONLINE" ? `Logger online, PCS not answering (link ${l})` : "Logger online, no recent PCS reading" };
  if (row.logger_state === "offline" || seen != null || row.last_reading_at) return { status: "offline", label: "Offline", reason: "Logger offline" };
  return { status: "offline", label: "Unknown", reason: "No status received yet" };
}

// ------------------------------------------------------------------ logger-wide status

/**
 * The status topic carries no PCS index, so the backend keeps the logger's status message on
 * the pcs_id=1 unit only (apply_pcs_status). Every other unit has status null, or only
 * {state: "offline"} after a Last Will. Its fields (state, pcs_link, pcs_error, uplink, fw,
 * heartbeat, poll counters…) describe the logger, so a unit without its own falls back to
 * pcs 1's, with whatever the unit does carry laid on top.
 */
export function loggerStatusOf(units: readonly PcsUnit[], unit: PcsUnit | undefined): { status: PcsUnit["status"]; at: PcsUnit["status_updated_at"] } {
  if (!unit) return { status: null, at: null };
  const first = unit.pcs_id === 1 ? undefined : units.find((u) => u.pcs_id === 1);
  if (!first?.status) return { status: unit.status, at: unit.status_updated_at };
  const own = unit.status ?? {};
  const at = (toMs(unit.status_updated_at) ?? 0) > (toMs(first.status_updated_at) ?? 0) ? unit.status_updated_at : first.status_updated_at;
  return { status: { ...first.status, ...own }, at };
}

/** Same for pcs_fleet rows: logger-wide fields of a pcs_id >= 2 row come from the logger's pcs 1 row when missing. */
export function withLoggerStatus<T extends PcsFleetRow>(rows: readonly T[]): T[] {
  const first = new Map(rows.filter((r) => r.pcs_id === 1).map((r) => [r.device_id, r]));
  return rows.map((r) => {
    const p = r.pcs_id === 1 ? undefined : first.get(r.device_id);
    if (!p) return r;
    return {
      ...r,
      pcs_link: r.pcs_link ?? p.pcs_link,
      pcs_state: r.pcs_state ?? p.pcs_state,
      pcs_age_s: r.pcs_age_s ?? p.pcs_age_s,
      uplink: r.uplink ?? p.uplink,
      fw: r.fw ?? p.fw,
      ...(r.pcs_error == null && p.pcs_error !== undefined ? { pcs_error: p.pcs_error } : {}),
    };
  });
}

// ------------------------------------------------------------------ faults

export const RESET: Record<PcsResetClass, { label: string; tone: Tone; hint: string }> = {
  COMMAND: { label: "Reset by command", tone: "amber", hint: PCS_RESET_TODO.COMMAND },
  AUTO: { label: "Clears itself", tone: "blue", hint: PCS_RESET_TODO.AUTO },
  POWER_OFF: { label: "Power cycle", tone: "orange", hint: PCS_RESET_TODO.POWER_OFF },
  MANUFACTURER: { label: "Manufacturer", tone: "red", hint: PCS_RESET_TODO.MANUFACTURER },
};

export function resetInfo(reset: string | null | undefined) {
  const k = reset ? String(reset).toUpperCase() : "";
  return RESET[k as PcsResetClass] ?? { label: k || "Unknown", tone: "gray" as Tone, hint: "Reset class not reported." };
}

export const isManufacturer = (reset: string | null | undefined) => String(reset ?? "").toUpperCase() === "MANUFACTURER";

/** FW1..FW8 = 0x1700..0x1707 */
export const FAULT_WORDS = PCS_FAULT_GROUPS.map((group, i) => ({ label: `FW${i + 1}`, register: `0x${(0x1700 + i).toString(16).toUpperCase()}`, group }));

const TABLE = new Map(PCS_FAULT_TABLE.map(([w, bit, name, reset]) => [`${(0x1700 + w).toString(16)}.${bit}`, { w, bit, name, reset }]));

/** "1706.8" (also "0x1706.8") -> fault-table row. */
export function describeFault(code: string) {
  const k = code.toLowerCase().replace(/^0x/, "");
  const hit = TABLE.get(k);
  const [reg, bit] = k.split(".");
  return {
    code: k,
    register: `0x${reg.toUpperCase()}`,
    bit: bit != null && bit !== "" ? Number(bit) : null,
    group: hit ? PCS_FAULT_GROUPS[hit.w] : null,
    name: hit?.name ?? null,
    reset: hit?.reset ?? null,
    what_to_do: hit ? PCS_RESET_TODO[hit.reset] : null,
  };
}

/**
 * Every active fault: the message's `active` list (with backend names) merged with EVERY set
 * bit of FW1..FW8 decoded through the fault table. The logger caps a message at 960 bytes and
 * drops faults that do not fit (`not_shown`), but the words still carry every bit, so this is
 * how those faults get a name. `fromWordsOnly` marks the ones missing from the message.
 */
export function activeFaults(active: PcsActiveFault[] | null | undefined, words: (number | null)[] | null | undefined): (PcsActiveFault & { fromWordsOnly?: boolean })[] {
  const out: (PcsActiveFault & { fromWordsOnly?: boolean })[] = [];
  const seen = new Set<string>();
  for (const f of active ?? []) {
    const d = describeFault(String(f.code ?? ""));
    seen.add(d.code);
    out.push({ ...f, name: f.name || d.name, reset: f.reset || d.reset, what_to_do: f.what_to_do || d.what_to_do, group: f.group || d.group, register: f.register || d.register, bit: f.bit ?? d.bit });
  }
  (words ?? []).forEach((w, i) => {
    const n = num(w);
    if (!n || i > 7) return;
    for (const b of bitsSet(n)) {
      const code = `${(0x1700 + i).toString(16)}.${b}`;
      if (seen.has(code)) continue;
      seen.add(code);
      const d = describeFault(code);
      out.push({ code, since: null, reset: d.reset, register: d.register, bit: b, group: d.group ?? PCS_FAULT_GROUPS[i], name: d.name ?? `Reserved bit ${b} of ${FAULT_WORDS[i].label}`, what_to_do: d.what_to_do, fromWordsOnly: true });
    }
  });
  return out;
}

// ------------------------------------------------------------------ misc

/** "PCS 1" unless the unit has a name. */
export const pcsLabel = (u: { name?: string | null; pcs_id?: number | null }) => (u.name?.trim() ? u.name.trim() : `PCS ${u.pcs_id ?? "?"}`);

/** Seconds -> "3 d 4 h" / "5 h 12 m" / "42 s". */
export function fmtDuration(seconds: unknown) {
  const s = num(seconds);
  if (s == null) return DASH;
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} m ${Math.round(s % 60)} s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} m`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** Any PCS reading with its unit; null -> "—", never 0. */
export const v = (x: unknown, unit = "", digits = 2) => fmtNum(x, digits, unit);

/** The live unit a fleet row / detail page shows: the status message's pcs_error, wherever it came from. */
export const pcsError = (u: Pick<PcsUnit, "status"> | null | undefined) => (u?.status?.pcs_error ? String(u.status.pcs_error) : null);
