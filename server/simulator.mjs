// Fleet simulator: each unit's data logger "reports" every ~5 s, like a real
// dongle pushing telemetry to the cloud. The server coalesces the reports and
// fans them out to WebSocket subscribers once per tick.

import { mulberry32, hashStr, INVERTER_MODELS } from "./seed.mjs";

const DAY = 86_400_000;
const STEP = 5 * 60_000; // history resolution
const REPORT_MS = Number(process.env.REPORT_MS || 5000);
const P_OFF = 0.00005; // chance per second an online logger drops off
const P_ON = 0.0012; // chance per second an offline logger comes back
const MODELS = new Map(INVERTER_MODELS.map((m) => [m.id, m]));

export const ALERT_TYPES = [
  { type: "Device Offline", severity: "critical", msg: "Data logger stopped reporting" },
  { type: "Device Online", severity: "info", msg: "Data logger reconnected" },
  { type: "Over Temperature", severity: "warning", msg: "Inverter temperature above 60 °C" },
  { type: "Grid Over Voltage", severity: "warning", msg: "Grid voltage exceeded 253 V" },
  { type: "Grid Under Frequency", severity: "warning", msg: "Grid frequency dropped below 49.5 Hz" },
  { type: "Isolation Fault", severity: "critical", msg: "PV insulation resistance too low" },
  { type: "Low Battery", severity: "warning", msg: "Battery SOC below 15 %" },
];
const FAULT_TYPES = ALERT_TYPES.filter((a) => !a.type.startsWith("Device"));

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (v, d = 2) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
export const dayStart = (ts) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const dayKey = (ts) => new Date(dayStart(ts)).toISOString().slice(0, 10);

export function sunAtHour(h) {
  if (h <= 6.25 || h >= 18.75) return 0;
  return Math.pow(Math.sin((Math.PI * (h - 6.25)) / 12.5), 1.25);
}
const hourOf = (ts) => {
  const d = new Date(ts);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
};

/** Parameter values for one instant, shared by live telemetry and history. */
function paramValues(unit, power, sun, rnd, soc, temp, todayEnergy, totalEnergy) {
  const on = power > 0;
  const pv1v = on ? 175 + 60 * Math.sqrt(sun) + (rnd() - 0.5) * 6 : 0;
  const pv2v = on ? pv1v - 4 + (rnd() - 0.5) * 6 : 0;
  const pv = on ? power * 1.035 : 0;
  const gv = 228 + rnd() * 12;
  const v = {
    "pv1-voltage": round(pv1v, 1),
    "pv1-current": round(on ? (pv * 0.52) / pv1v : 0),
    "pv2-voltage": round(pv2v, 1),
    "pv2-current": round(on ? (pv * 0.48) / pv2v : 0),
    "total-pv-power": Math.round(pv),
    "grid-voltage": round(gv, 1),
    "grid-current": round(power / gv),
    "grid-frequency": round(49.92 + rnd() * 0.16),
    "active-power": Math.round(power),
    "inverter-temperature": round(temp, 1),
    "dc-temperature": round(temp - 2.5, 1),
    "today-energy": round(todayEnergy),
    "total-energy": round(totalEnergy, 1),
  };
  if (unit.hybrid) {
    const bc = on ? Math.min(25, (power * 0.12) / 52) : -(1.2 + rnd() * 0.6);
    const bv = 48 + soc * 0.065;
    v["battery-current"] = round(bc, 1);
    v["battery-voltage"] = round(bv, 1);
    v["battery-power"] = Math.round(bv * bc);
    v["battery-soc"] = round(soc, 1);
    v["bus-voltage"] = round(370 + rnd() * 20, 1);
  }
  return v;
}

export class Simulator {
  constructor({ units, demo = true }) {
    this.units = units;
    this.byId = new Map(units.map((u) => [u.id, u]));
    this.demo = demo;
    this.rnd = mulberry32(Date.now() & 0xffffffff);
    this.state = new Map();
    this.changed = new Set();
    this.newAlerts = [];
    this.alerts = [];
    this.alertSeq = 0;
    this.day = dayKey(Date.now());
    this.profileCache = new Map();

    const now = Date.now();
    const init = mulberry32(4242);
    for (const u of units) {
      const dead = init() < 0.06; // loggers without internet for days
      const online = !dead && init() > 0.05;
      const pr = 0.74 + init() * 0.14;
      const lastSeen = dead
        ? now - Math.floor((1 + init() * 6) * DAY)
        : online
          ? now - Math.floor(init() * REPORT_MS)
          : now - Math.floor(init() * 3_600_000);
      const todayEnergy = this.energyFromProfile(u, dayStart(now), Math.min(now, lastSeen), pr);
      const ageDays = Math.max(1, (now - u.registeredAt) / DAY);
      this.state.set(u.id, {
        dead,
        online,
        pr,
        lastSeen,
        power: 0,
        todayEnergy,
        totalEnergy: (u.capacityW / 1000) * 4.1 * ageDays * pr,
        temp: 30,
        soc: 40 + init() * 55,
        rssi: -55 - Math.floor(init() * 40),
        cloud: 0.8 + init() * 0.2,
        faults: 0,
        nextAt: now + Math.floor(init() * REPORT_MS),
        controls: null,
      });
    }
    this.seedAlerts(now);
  }

  liveSun(now) {
    const s = sunAtHour(hourOf(now));
    // Demo mode keeps the fleet producing outside daylight so the UI is lively.
    if (this.demo && s < 0.15) return 0.55 + 0.25 * Math.sin(now / 300_000);
    return s;
  }

  /** Advance the simulation by one tick. Returns ids that reported. */
  tick(now = Date.now()) {
    const r = this.rnd;
    const today = dayKey(now);
    if (today !== this.day) {
      this.day = today;
      for (const s of this.state.values()) s.todayEnergy = 0;
    }
    const sun = this.liveSun(now);
    for (const u of this.units) {
      const s = this.state.get(u.id);
      if (!s.dead) {
        if (s.online && r() < P_OFF) {
          s.online = false;
          s.power = 0;
          this.changed.add(u.id);
          this.raise(u, ALERT_TYPES[0], now);
          continue;
        }
        if (!s.online && r() < P_ON) {
          s.online = true;
          s.nextAt = now;
          this.raise(u, ALERT_TYPES[1], now);
        }
      }
      if (!s.online || s.nextAt > now) continue;

      const dt = Math.min(now - s.lastSeen, 60_000);
      s.cloud = clamp(s.cloud + (r() - 0.5) * 0.06, 0.5, 1);
      s.power = Math.max(0, Math.round(u.capacityW * sun * s.pr * s.cloud * (0.97 + r() * 0.06)));
      s.todayEnergy += (s.power * dt) / 3.6e9;
      s.totalEnergy += (s.power * dt) / 3.6e9;
      s.temp = 27 + 32 * sun * s.cloud + (r() - 0.5) * 1.5;
      if (u.hybrid) s.soc = clamp(s.soc + (sun > 0.2 ? 0.04 : -0.03), 8, 100);
      s.rssi = clamp(s.rssi + Math.round((r() - 0.5) * 4), -105, -45);
      if (!s.faults && r() < 0.00002) {
        s.faults = 1;
        this.raise(u, FAULT_TYPES[Math.floor(r() * FAULT_TYPES.length)], now);
      } else if (s.faults && r() < 0.01) {
        s.faults = 0;
      }
      s.lastSeen = now;
      s.nextAt = now + REPORT_MS * (0.8 + r() * 0.4);
      this.changed.add(u.id);
    }
  }

  drainChanged() {
    const ids = [...this.changed];
    this.changed.clear();
    return ids;
  }

  drainAlerts() {
    const a = this.newAlerts;
    this.newAlerts = [];
    return a;
  }

  // ------------------------------------------------------------ projections
  summary(id) {
    const s = this.state.get(id);
    return { id, online: s.online, power: s.power, todayEnergy: round(s.todayEnergy), lastSeen: s.lastSeen, faults: s.faults };
  }

  telemetry(id) {
    const u = this.byId.get(id);
    const s = this.state.get(id);
    const rnd = mulberry32(hashStr(id) ^ s.lastSeen);
    return {
      id,
      ts: s.lastSeen,
      online: s.online,
      power: s.power,
      capacityW: u.capacityW,
      todayEnergy: round(s.todayEnergy),
      temperature: s.online ? round(s.temp, 1) : 0,
      faults: s.faults,
      rssi: s.online ? s.rssi : null,
      values: paramValues(u, s.online ? s.power : 0, this.liveSun(s.lastSeen), rnd, s.soc, s.online ? s.temp : 0, s.todayEnergy, s.totalEnergy),
    };
  }

  unitDetail(id) {
    const u = this.byId.get(id);
    if (!u) return null;
    return { ...u, live: this.summary(id) };
  }

  stats(extra) {
    let online = 0, power = 0, energy = 0, capacity = 0, faults = 0;
    const zones = {};
    for (const u of this.units) {
      const s = this.state.get(u.id);
      const z = (zones[u.zone] ??= { units: 0, online: 0, powerW: 0, capacityW: 0 });
      z.units++;
      z.capacityW += u.capacityW;
      capacity += u.capacityW;
      energy += s.todayEnergy;
      if (s.faults) faults++;
      if (s.online) {
        online++;
        power += s.power;
        z.online++;
        z.powerW += s.power;
      }
    }
    const since = Date.now() - DAY;
    let alerts24h = 0;
    for (const a of this.alerts) {
      if (a.ts < since) break;
      if (a.severity !== "info") alerts24h++;
    }
    return {
      ts: Date.now(),
      units: this.units.length,
      connected: online,
      disconnected: this.units.length - online,
      powerW: power,
      capacityW: capacity,
      todayEnergyKWh: round(energy, 1),
      unitsWithFaults: faults,
      alerts24h,
      zones,
      ...extra,
    };
  }

  // ------------------------------------------------------------ alerts
  raise(u, def, ts) {
    const a = {
      id: `al-${++this.alertSeq}`,
      ts,
      unitId: u.id,
      siteName: u.siteName,
      agencyName: u.agencyName,
      zone: u.zone,
      type: def.type,
      severity: def.severity,
      message: def.msg,
      read: false,
    };
    this.alerts.unshift(a);
    if (this.alerts.length > 20_000) this.alerts.length = 20_000;
    this.newAlerts.push(a);
  }

  seedAlerts(now) {
    const r = mulberry32(31337);
    const seeded = [];
    for (let i = 0; i < 1500; i++) {
      const u = this.units[Math.floor(r() * this.units.length)];
      const def = ALERT_TYPES[Math.floor(r() * ALERT_TYPES.length)];
      seeded.push({
        id: `al-s${i}`, ts: now - Math.floor(r() * 30 * DAY), unitId: u.id, siteName: u.siteName, agencyName: u.agencyName,
        zone: u.zone, type: def.type, severity: def.severity, message: def.msg, read: r() < 0.6,
      });
    }
    this.alerts = seeded.sort((a, b) => b.ts - a.ts);
  }

  // ------------------------------------------------------------ history
  /** Deterministic 5-minute profile for one unit and one calendar day. */
  dayProfile(u, start) {
    const key = `${u.id}|${start}`;
    const hit = this.profileCache.get(key);
    if (hit) return hit;
    const s = this.state.get(u.id);
    const rnd = mulberry32(hashStr(key));
    let cloud = 0.8 + rnd() * 0.2;
    // occasional overcast day
    const overcast = rnd() < 0.12 ? 0.45 + rnd() * 0.3 : 1;
    let soc = 35 + rnd() * 30;
    let energy = 0;
    const pts = [];
    for (let t = start + 5.5 * 3_600_000; t <= start + 19.5 * 3_600_000; t += STEP) {
      const sun = sunAtHour(hourOf(t));
      cloud = clamp(cloud + (rnd() - 0.5) * 0.08, 0.55, 1);
      const power = Math.round(u.capacityW * sun * (s?.pr ?? 0.8) * cloud * overcast * (0.97 + rnd() * 0.06));
      energy += (power * STEP) / 3.6e9;
      if (u.hybrid) soc = clamp(soc + (sun > 0.2 ? 0.6 : -0.2), 8, 100);
      const temp = 27 + 32 * sun * cloud * overcast + (rnd() - 0.5);
      pts.push({ ts: t, sun, power, energy, soc, temp, seed: rnd() * 1e9 });
    }
    if (this.profileCache.size > 5000) this.profileCache.clear();
    this.profileCache.set(key, pts);
    return pts;
  }

  energyFromProfile(u, start, until, pr) {
    let e = 0;
    for (let t = start + 5.5 * 3_600_000; t <= Math.min(until, start + 19.5 * 3_600_000); t += STEP) {
      e += (u.capacityW * sunAtHour(hourOf(t)) * pr * 0.88 * STEP) / 3.6e9;
    }
    return e;
  }

  history(id, keys, from, to) {
    const u = this.byId.get(id);
    const s = this.state.get(id);
    const now = Date.now();
    to = Math.min(to, now);
    from = Math.max(from, dayStart(u.registeredAt), to - 92 * DAY);
    const span = to - from;
    const every = span <= 1.5 * DAY ? 1 : span <= 8 * DAY ? 3 : 12; // 5 / 15 / 60 min
    const multiDay = span > 1.5 * DAY;
    const points = [];
    const baseEnergy = s.totalEnergy - s.todayEnergy;
    for (let d = dayStart(from); d <= to; d += DAY) {
      const prof = this.dayProfile(u, d);
      let n = 0;
      for (const p of prof) {
        if (n++ % every) continue;
        if (p.ts < from || p.ts > to) continue;
        if (s.dead && p.ts > s.lastSeen) break;
        const rnd = mulberry32(p.seed);
        const v = paramValues(u, p.power, p.sun, rnd, p.soc, p.temp, p.energy, baseEnergy - (dayStart(now) - d) / DAY * 3 + p.energy);
        points.push([p.ts, ...keys.map((k) => v[k] ?? null)]);
      }
      if (multiDay) points.push([d + 20 * 3_600_000, ...keys.map(() => null)]);
    }
    return { keys, from, to, points };
  }

  energyMonth(id, year, month) {
    const u = this.byId.get(id);
    const s = this.state.get(id);
    const today = dayStart(Date.now());
    const days = new Date(year, month + 1, 0).getDate();
    const out = [];
    for (let d = 1; d <= days; d++) {
      const start = new Date(year, month, d).getTime();
      let kwh;
      if (start > today) kwh = null;
      else if (start === today) kwh = round(s.todayEnergy);
      else if (start < dayStart(u.registeredAt) || (s.dead && start > s.lastSeen)) kwh = 0;
      else {
        const prof = this.dayProfile(u, start);
        kwh = round(prof[prof.length - 1].energy);
      }
      out.push({ day: d, date: start, kwh });
    }
    return out;
  }

  fleetPowerToday() {
    const start = dayStart(Date.now());
    const now = Date.now();
    let cap = 0, online = 0;
    for (const u of this.units) {
      cap += u.capacityW;
      if (this.state.get(u.id).online) online++;
    }
    const frac = online / this.units.length;
    const rnd = mulberry32(hashStr(dayKey(now)));
    const pts = [];
    for (let t = start + 5.5 * 3_600_000; t <= Math.min(now, start + 19.5 * 3_600_000); t += STEP) {
      pts.push([t, Math.round(cap * sunAtHour(hourOf(t)) * 0.8 * frac * (0.9 + rnd() * 0.08))]);
    }
    return pts;
  }

  // ------------------------------------------------------------ control
  controls(id) {
    const u = this.byId.get(id);
    const s = this.state.get(id);
    const model = MODELS.get(u.modelId);
    if (!s.controls) {
      s.controls = {};
      for (const w of model.writable) {
        const v = w.default === "capacity" ? u.capacityW : w.default;
        s.controls[w.key] = { value: v, updatedAt: v == null ? null : u.registeredAt };
      }
    }
    return model.writable.map((w) => ({ ...w, ...s.controls[w.key] }));
  }

  applyCommand(id, key, value) {
    const u = this.byId.get(id);
    if (!u) return { ok: false, error: "Unknown unit" };
    const s = this.state.get(id);
    const def = MODELS.get(u.modelId).writable.find((w) => w.key === key);
    if (!def) return { ok: false, error: "Unknown parameter" };
    if (def.input === "number") {
      const n = Number(value);
      if (!Number.isFinite(n) || n < def.min || n > def.max) return { ok: false, error: `Value must be between ${def.min} and ${def.max}` };
      value = n;
    } else if (!def.options.includes(value)) {
      return { ok: false, error: "Invalid option" };
    }
    if (!s.online) return { ok: false, error: "Unit is offline, command not delivered" };
    this.controls(id);
    s.controls[key] = { value, updatedAt: Date.now() };
    return { ok: true, key, value, appliedAt: Date.now(), name: def.name };
  }
}
