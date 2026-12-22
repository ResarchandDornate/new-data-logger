import { num, toMs } from "./format";
import type { InverterUnit, Reading } from "./types";

/** An inverter is shown Offline only after this long without output (or without data). */
export const OFFLINE_AFTER_MIN = 20;
const LIMIT = OFFLINE_AFTER_MIN * 60_000;

export type UnitPresenceState = "online" | "offline" | "fault";
export interface UnitPresence {
  state: UnitPresenceState;
  /** short explanation for tooltips, e.g. "0 W for 12 min" */
  reason: string;
  /** start of the current run of 0 W readings, if the unit is at 0 W */
  zeroSince: number | null;
}

const mins = (ms: number) => Math.max(0, Math.round(ms / 60_000));

/**
 * Display state of one inverter:
 *  - no reading for more than 20 min            -> Offline ("No data for N min")
 *  - active fault                                 -> Fault
 *  - producing (> 0 W)                            -> Online
 *  - sending 0 W for less than 20 min             -> Online ("0 W for N min")
 *  - sending 0 W continuously for 20 min or more  -> Offline ("0 W for N min")
 *
 * `rows` are this unit's recent readings, newest first.
 * If the logger's clock is unsynced, reading timestamps can't be trusted for age,
 * so freshness falls back to when the server last heard from the logger.
 */
export function deriveUnitPresence(unit: InverterUnit, rows: Reading[], now: number, loggerHeardAt: number | null, loggerUnsynced: boolean): UnitPresence {
  const latestTs = toMs(unit.latest?.timestamp);
  const rowTs = toMs(rows[0]?.timestamp);
  const lastTs = Math.max(latestTs ?? 0, rowTs ?? 0) || null;

  if (lastTs == null) return { state: "offline", reason: "Never reported", zeroSince: null };

  const age = now - lastTs;
  const heardRecently = loggerHeardAt != null && now - loggerHeardAt <= LIMIT;
  if (age > LIMIT && !(loggerUnsynced && heardRecently)) {
    return { state: "offline", reason: `No data for ${mins(age)} min`, zeroSince: null };
  }

  const faulty = unit.state === "fault" || !!unit.latest?.hw_fault || (unit.latest?.active_faults?.length ?? 0) > 0;
  if (faulty) return { state: "fault", reason: unit.latest?.active_faults?.join(", ") || "Hardware fault", zeroSince: null };

  // newest value: units/ "latest" if it is at least as new as the readings page
  const latestPower = latestTs != null && latestTs >= (rowTs ?? 0) ? num(unit.latest?.power) : num(rows[0]?.power);
  if (latestPower != null && latestPower > 0) return { state: "online", reason: "Producing", zeroSince: null };

  // walk back through the trailing run of 0 W / unreported readings
  let zeroSince = lastTs;
  for (const r of rows) {
    const p = num(r.power);
    if (p != null && p > 0) break;
    zeroSince = toMs(r.timestamp) ?? zeroSince;
  }
  const zeroFor = now - zeroSince;
  if (zeroFor >= LIMIT) return { state: "offline", reason: `0 W for ${mins(zeroFor)} min`, zeroSince };
  return { state: "online", reason: `0 W for ${mins(zeroFor)} min (offline after ${OFFLINE_AFTER_MIN})`, zeroSince };
}
