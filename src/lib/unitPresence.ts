import { num, toMs } from "./format";
import { ONLINE_GRACE_MIN, graceMinutes } from "./status";
import type { InverterUnit, Reading } from "./types";

/**
 * An inverter is shown Offline only after this long without output (or without data).
 * Same single grace window as the dataloggers (ONLINE_GRACE_MIN, 25); pages should prefer
 * graceMinutes(response.online_grace_minutes) so the backend value wins.
 */
export const OFFLINE_AFTER_MIN = ONLINE_GRACE_MIN;

export type UnitPresenceState = "online" | "offline" | "fault";
export interface UnitPresence {
  state: UnitPresenceState;
  /** short explanation for tooltips, e.g. "0 W for 12 min" */
  reason: string;
  /** last time the unit produced power (> 0 W), if it is currently at 0 W */
  zeroSince: number | null;
  /**
   * The backend unit_is_online rule (fresh live reading AND power > 0 within the window),
   * independent of faults. Used for "X of Y online" counts so they match units_online in
   * units/, site-summary and fleet-summary; a faulted-but-producing unit counts as online.
   */
  online: boolean;
}

const mins = (ms: number) => Math.max(0, Math.round(ms / 60_000));

/**
 * Display state of one inverter:
 *  - no reading for more than the grace window  -> Offline ("No data for N min")
 *  - active fault                                 -> Fault
 *  - producing (> 0 W)                            -> Online
 *  - sending 0 W for less than the grace window   -> Online ("0 W for N min")
 *  - sending 0 W continuously for the window+    -> Offline ("0 W for N min")
 * The window is graceMinutes(graceMin): the backend online_grace_minutes, default 25.
 *
 * `rows` are this unit's recent readings, newest first.
 * If the logger's clock is unsynced, reading timestamps can't be trusted for age,
 * so freshness falls back to when the server last heard from the logger.
 */
export function deriveUnitPresence(unit: InverterUnit, rows: Reading[], now: number, loggerHeardAt: number | null, loggerUnsynced: boolean, graceMin?: number | null): UnitPresence {
  const grace = graceMinutes(graceMin);
  const LIMIT = grace * 60_000;
  const latestTs = toMs(unit.latest?.timestamp);
  const rowTs = toMs(rows[0]?.timestamp);
  const lastTs = Math.max(latestTs ?? 0, rowTs ?? 0) || null;

  if (lastTs == null) return { state: "offline", reason: "Never reported", zeroSince: null, online: false };

  const age = now - lastTs;
  const heardRecently = loggerHeardAt != null && now - loggerHeardAt <= LIMIT;
  if (age > LIMIT && !(loggerUnsynced && heardRecently)) {
    return { state: "offline", reason: `No data for ${mins(age)} min`, zeroSince: null, online: false };
  }

  // 0 W rule, same as the backend: online only if a LIVE reading with power > 0 exists within
  // the window. Age from the newest such reading (units/ last_generating_at, or a newer one on
  // the readings page), NOT from the first zero, and ignore backlog (queued_offline) rows.
  const latestPower = latestTs != null && latestTs >= (rowTs ?? 0) ? num(unit.latest?.power) : num(rows[0]?.power);
  let lastGen = toMs(unit.last_generating_at);
  for (const r of rows) {
    if (r.queued_offline) continue;
    const p = num(r.power);
    if (p != null && p > 0) {
      const t = toMs(r.timestamp);
      if (t != null) lastGen = Math.max(lastGen ?? 0, t);
      break; // rows are newest first
    }
  }
  if (latestPower != null && latestPower > 0 && !unit.latest?.queued_offline) lastGen = Math.max(lastGen ?? 0, lastTs);

  let generating: boolean;
  let reason: string;
  if (lastGen != null) {
    const zeroFor = Math.max(0, now - lastGen);
    generating = zeroFor <= LIMIT || (latestPower != null && latestPower > 0);
    reason = latestPower != null && latestPower > 0 ? "Producing" : `0 W for ${mins(zeroFor)} min${generating ? ` (offline after ${grace})` : ""}`;
  } else if (unit.last_generating_at === undefined) {
    // old backend without last_generating_at and no output on the (capped) page: trust its verdict
    generating = !!unit.is_online;
    reason = generating ? `0 W (offline after ${grace} min without output)` : `No output for ${grace}+ min`;
  } else {
    generating = false;
    reason = "Never produced";
  }
  const zeroSince = latestPower != null && latestPower > 0 ? null : lastGen;

  const faulty = unit.state === "fault" || !!unit.latest?.hw_fault || (unit.latest?.active_faults?.length ?? 0) > 0;
  if (faulty) return { state: "fault", reason: unit.latest?.active_faults?.join(", ") || "Hardware fault", zeroSince, online: generating };

  return { state: generating ? "online" : "offline", reason, zeroSince, online: generating };
}

/**
 * Inverters counted as online: the backend unit_is_online rule (fresh + produced within the
 * window), faults ignored, so this equals units_online from units/, site-summary and
 * fleet-summary. Falls back to the backend's per-unit is_online while presence is loading.
 */
export function countUnitsOnline(units: InverterUnit[], presence: Map<number, UnitPresence>): number {
  return units.filter((u) => presence.get(u.unit_id)?.online ?? !!u.is_online).length;
}
