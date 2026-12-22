// Mock monitoring backend: REST (paginated, filterable) + WebSocket fan-out.
// Replace with the real backend by pointing NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL elsewhere.
//
//   UNITS=5000 node server/server.mjs      # simulate a bigger fleet
//   SIM_CLOCK=real node server/server.mjs  # follow the real sun (0 W at night)

import http from "node:http";
import { WebSocketServer } from "ws";
import { AGENCIES, INVERTER_MODELS, ROLES, USERS, ZONES, buildFleet, seedAuditLogs } from "./seed.mjs";
import { Simulator, ALERT_TYPES } from "./simulator.mjs";

const PORT = Number(process.env.PORT || 8080);
const UNIT_COUNT = Number(process.env.UNITS || 1200);
const TICK_MS = 1000;
const STATS_MS = 2000;
const MAX_BUFFERED = 2 * 1024 * 1024; // skip a frame for clients that can't keep up

const { sites, units } = buildFleet(UNIT_COUNT);
const sim = new Simulator({ units, demo: process.env.SIM_CLOCK !== "real" });
const users = [...USERS];
const agencies = [...AGENCIES];
const auditLogs = seedAuditLogs();
const ME = users[0];

// --------------------------------------------------------------------------- helpers
function audit(event, description, user = ME) {
  auditLogs.unshift({ id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ts: Date.now(), event, userId: user.id, userName: user.name, description });
}

function paginate(rows, query, { search = [], sortable = {} } = {}) {
  const q = (query.get("q") || "").trim().toLowerCase();
  if (q) rows = rows.filter((r) => search.some((f) => String(f(r) ?? "").toLowerCase().includes(q)));
  const sort = query.get("sort");
  const dir = query.get("dir") === "asc" ? 1 : -1;
  if (sort && sortable[sort]) {
    const get = sortable[sort];
    rows = [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      return (x > y ? 1 : x < y ? -1 : 0) * dir;
    });
  }
  const pageSize = Math.min(500, Math.max(1, Number(query.get("pageSize") || 20)));
  const page = Math.max(1, Number(query.get("page") || 1));
  return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
}

const listParam = (query, name) => (query.get(name) || "").split(",").filter(Boolean);

function rangeParam(query) {
  const from = Number(query.get("from")) || Date.now() - 86_400_000;
  const to = Number(query.get("to")) || Date.now();
  return [from, to];
}

function json(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let data = "";
  for await (const chunk of req) data += chunk;
  try {
    return data ? JSON.parse(data) : {};
  } catch {
    return {};
  }
}

function counts() {
  return { sites: sites.length, agencies: agencies.length, users: users.length, roles: ROLES.length };
}

// --------------------------------------------------------------------------- routes
const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "$");
  routes.push({ method, re, keys, handler });
};

route("GET", "/api/stats", () => sim.stats(counts()));
route("GET", "/api/fleet/power", () => ({ points: sim.fleetPowerToday() }));

// IAM
route("GET", "/api/roles", () => ROLES.map((r) => ({ ...r, users: users.filter((u) => u.roles.includes(r.id)).length })));
route("GET", "/api/users", ({ query }) => {
  const roles = listParam(query, "roles");
  const zones = listParam(query, "zones");
  let rows = users;
  if (roles.length) rows = rows.filter((u) => u.roles.some((r) => roles.includes(r)));
  if (zones.length) rows = rows.filter((u) => u.zones.some((z) => zones.includes(z)));
  return paginate(rows, query, { search: [(u) => u.name, (u) => u.email], sortable: { name: (u) => u.name.toLowerCase(), email: (u) => u.email, createdAt: (u) => u.createdAt } });
});
route("POST", "/api/users", ({ body }) => {
  if (!body.name || !body.email) return [400, { error: "Name and email are required" }];
  if (users.some((u) => u.email.toLowerCase() === body.email.toLowerCase())) return [409, { error: "A user with this email already exists" }];
  const u = { id: `u-${Date.now()}`, name: body.name, email: body.email, roles: body.roles || [], zones: body.zones || [], status: "invited", createdAt: Date.now(), lastLoginAt: null };
  users.unshift(u);
  audit("User Created", `User '${ME.name}' created user '${u.name}' (${u.email})`);
  return [201, u];
});
route("PUT", "/api/users/:id", ({ params, body }) => {
  const u = users.find((x) => x.id === params.id);
  if (!u) return [404, { error: "User not found" }];
  Object.assign(u, { name: body.name ?? u.name, email: body.email ?? u.email, roles: body.roles ?? u.roles, zones: body.zones ?? u.zones });
  audit("User Updated", `User '${ME.name}' updated user '${u.name}'`);
  return u;
});
route("DELETE", "/api/users/:id", ({ params }) => {
  const i = users.findIndex((x) => x.id === params.id);
  if (i < 0) return [404, { error: "User not found" }];
  if (users[i].id === ME.id) return [400, { error: "You cannot delete your own account" }];
  const [u] = users.splice(i, 1);
  audit("User Deleted", `User '${ME.name}' deleted user '${u.name}'`);
  return { ok: true };
});

// Zones
route("GET", "/api/zones", () => {
  const st = sim.stats();
  return ZONES.map((z) => ({
    ...z,
    agencies: agencies.filter((a) => a.zone === z.id).length,
    sites: sites.filter((s) => s.zone === z.id).length,
    users: users.filter((u) => u.zones.includes(z.id)).length,
    ...(st.zones[z.id] ?? { units: 0, online: 0, powerW: 0, capacityW: 0 }),
  }));
});

// Agencies
route("GET", "/api/agencies", ({ query }) => {
  const unitCount = new Map();
  for (const u of units) unitCount.set(u.agencyId, (unitCount.get(u.agencyId) || 0) + 1);
  const rows = agencies.map((a) => ({ ...a, units: unitCount.get(a.id) || 0 }));
  return paginate(rows, query, {
    search: [(a) => a.name, (a) => a.city],
    sortable: { name: (a) => a.name.toLowerCase(), city: (a) => a.city, state: (a) => a.state, units: (a) => a.units, createdAt: (a) => a.createdAt, updatedAt: (a) => a.updatedAt },
  });
});
route("POST", "/api/agencies", ({ body }) => {
  if (!body.name || !body.city || !body.state) return [400, { error: "Name, city and state are required" }];
  const zone = ZONES.find((z) => z.states.includes(body.state))?.id ?? "west";
  const a = { id: `ag-${Date.now()}`, name: body.name, type: body.type || "Distributor", city: body.city, state: body.state, zone, contactName: body.contactName || "", phone: body.phone || "", createdAt: Date.now(), updatedAt: Date.now() };
  agencies.unshift(a);
  audit("Agency Created", `User '${ME.name}' created agency '${a.name}'`);
  return [201, a];
});
route("PUT", "/api/agencies/:id", ({ params, body }) => {
  const a = agencies.find((x) => x.id === params.id);
  if (!a) return [404, { error: "Agency not found" }];
  for (const k of ["name", "type", "city", "state", "contactName", "phone"]) if (body[k] != null) a[k] = body[k];
  a.zone = ZONES.find((z) => z.states.includes(a.state))?.id ?? a.zone;
  a.updatedAt = Date.now();
  audit("Agency Updated", `User '${ME.name}' updated agency '${a.name}'`);
  return a;
});
route("DELETE", "/api/agencies/:id", ({ params }) => {
  const i = agencies.findIndex((x) => x.id === params.id);
  if (i < 0) return [404, { error: "Agency not found" }];
  if (units.some((u) => u.agencyId === params.id)) return [409, { error: "This agency still has units assigned. Move them first." }];
  const [a] = agencies.splice(i, 1);
  audit("Agency Deleted", `User '${ME.name}' deleted agency '${a.name}'`);
  return { ok: true };
});

// Inverter models
route("GET", "/api/inverters", () => {
  const n = new Map();
  for (const u of units) n.set(u.modelId, (n.get(u.modelId) || 0) + 1);
  return INVERTER_MODELS.map(({ readable, writable, ...m }) => ({ ...m, units: n.get(m.id) || 0, readableCount: readable.length, writableCount: writable.length }));
});
route("GET", "/api/inverters/:id", ({ params }) => INVERTER_MODELS.find((m) => m.id === params.id) ?? [404, { error: "Model not found" }]);

// Sites
route("GET", "/api/sites", ({ query }) => {
  const zone = query.get("zone");
  let rows = sites;
  if (zone) rows = rows.filter((s) => s.zone === zone);
  return paginate(rows, query, {
    search: [(s) => s.name, (s) => s.city, (s) => s.agencyName, (s) => s.id],
    sortable: { name: (s) => s.name, city: (s) => s.city, agency: (s) => s.agencyName, capacity: (s) => s.capacityW, units: (s) => s.unitIds.length, createdAt: (s) => s.createdAt },
  });
});

// Units
route("GET", "/api/units", ({ query }) => {
  const status = query.get("status");
  const agency = query.get("agency");
  const zone = query.get("zone");
  const model = query.get("model");
  let rows = units;
  if (agency) rows = rows.filter((u) => u.agencyId === agency);
  if (zone) rows = rows.filter((u) => u.zone === zone);
  if (model) rows = rows.filter((u) => u.modelId === model);
  if (status) rows = rows.filter((u) => sim.state.get(u.id).online === (status === "online"));
  const live = (u) => sim.state.get(u.id);
  const page = paginate(rows, query, {
    search: [(u) => u.id, (u) => u.siteName, (u) => u.city, (u) => u.agencyName, (u) => u.dataLoggerId],
    sortable: {
      id: (u) => u.id, site: (u) => u.siteName, agency: (u) => u.agencyName, model: (u) => u.modelName,
      power: (u) => live(u).power, lastSeen: (u) => live(u).lastSeen, status: (u) => (live(u).online ? 1 : 0),
    },
  });
  page.items = page.items.map((u) => ({ ...u, live: sim.summary(u.id) }));
  return page;
});
route("GET", "/api/units/:id", ({ params }) => sim.unitDetail(params.id) ?? [404, { error: "Unit not found" }]);
route("GET", "/api/units/:id/telemetry", ({ params }) => (sim.byId.has(params.id) ? sim.telemetry(params.id) : [404, { error: "Unit not found" }]));
route("GET", "/api/units/:id/history", ({ params, query }) => {
  if (!sim.byId.has(params.id)) return [404, { error: "Unit not found" }];
  const keys = listParam(query, "keys").slice(0, 3);
  const [from, to] = rangeParam(query);
  return sim.history(params.id, keys, from, to);
});
route("GET", "/api/units/:id/energy", ({ params, query }) => {
  if (!sim.byId.has(params.id)) return [404, { error: "Unit not found" }];
  const now = new Date();
  return { days: sim.energyMonth(params.id, Number(query.get("year") ?? now.getFullYear()), Number(query.get("month") ?? now.getMonth())) };
});
route("GET", "/api/units/:id/controls", ({ params }) => (sim.byId.has(params.id) ? sim.controls(params.id) : [404, { error: "Unit not found" }]));

// Alerts
function filterAlerts(query) {
  const [from, to] = rangeParam(query);
  const types = listParam(query, "types");
  const unit = query.get("unit");
  const read = query.get("read");
  return sim.alerts.filter(
    (a) => a.ts >= from && a.ts <= to && (!types.length || types.includes(a.type)) && (!unit || a.unitId === unit) && (read == null || read === "" || a.read === (read === "true")),
  );
}
route("GET", "/api/alerts/types", () => ALERT_TYPES.map((a) => ({ type: a.type, severity: a.severity })));
route("GET", "/api/alerts", ({ query }) =>
  paginate(filterAlerts(query), query, {
    search: [(a) => a.unitId, (a) => a.siteName, (a) => a.agencyName],
    sortable: { ts: (a) => a.ts, type: (a) => a.type, unitId: (a) => a.unitId, severity: (a) => a.severity },
  }),
);
route("POST", "/api/alerts/read", ({ body }) => {
  const ids = new Set(body.ids || []);
  let n = 0;
  for (const a of sim.alerts) if ((body.all || ids.has(a.id)) && !a.read) (a.read = true), n++;
  return { updated: n };
});

// Audit logs
route("GET", "/api/audit-logs/events", () => [...new Set(auditLogs.map((l) => l.event))].sort());
route("GET", "/api/audit-logs", ({ query }) => {
  const [from, to] = rangeParam(query);
  const events = listParam(query, "events");
  const rows = auditLogs.filter((l) => l.ts >= from && l.ts <= to && (!events.length || events.includes(l.event)));
  return paginate(rows, query, { search: [(l) => l.userName, (l) => l.description], sortable: { ts: (l) => l.ts, event: (l) => l.event, user: (l) => l.userName } });
});

route("GET", "/api/me", () => ME);

// --------------------------------------------------------------------------- http server
const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return json(res, 204, {});
  const url = new URL(req.url, `http://${req.headers.host}`);
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = url.pathname.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    try {
      const body = req.method === "POST" || req.method === "PUT" ? await readBody(req) : undefined;
      const out = await r.handler({ params, query: url.searchParams, body });
      if (Array.isArray(out) && typeof out[0] === "number") return json(res, out[0], out[1]);
      return json(res, 200, out);
    } catch (e) {
      console.error(e);
      return json(res, 500, { error: "Internal error" });
    }
  }
  json(res, 404, { error: "Not found" });
});

// --------------------------------------------------------------------------- websocket fan-out
// Topics:
//   stats                 fleet aggregates every 2 s
//   alerts                new alerts as they happen
//   unit-summary:<id>     compact live row for one unit (list views subscribe to visible rows only)
//   unit:<id>             full telemetry for one unit (detail view)
const wss = new WebSocketServer({ server, path: "/ws", perMessageDeflate: { threshold: 1024 } });
const subscribers = new Map(); // topic -> Set<ws>

function send(ws, msg) {
  if (ws.readyState !== ws.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFERED) return; // slow client: drop this frame, state catches up next report
  ws.send(JSON.stringify(msg));
}

function subscribe(ws, topics) {
  const summaries = [];
  for (const t of topics) {
    if (typeof t !== "string" || ws.topics.size > 5000) continue;
    if (!subscribers.has(t)) subscribers.set(t, new Set());
    subscribers.get(t).add(ws);
    ws.topics.add(t);
    // send current state immediately so the UI never waits for the next report
    if (t === "stats") send(ws, { type: "event", topic: "stats", data: sim.stats(counts()) });
    else if (t.startsWith("unit-summary:")) {
      const id = t.slice(13);
      if (sim.byId.has(id)) summaries.push(sim.summary(id));
    } else if (t.startsWith("unit:")) {
      const id = t.slice(5);
      if (sim.byId.has(id)) send(ws, { type: "event", topic: "unit", data: sim.telemetry(id) });
    }
  }
  if (summaries.length) send(ws, { type: "event", topic: "unit-summary", data: summaries });
}

function unsubscribe(ws, topics) {
  for (const t of topics) {
    subscribers.get(t)?.delete(ws);
    if (subscribers.get(t)?.size === 0) subscribers.delete(t);
    ws.topics.delete(t);
  }
}

wss.on("connection", (ws) => {
  ws.topics = new Set();
  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));
  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    switch (msg.type) {
      case "subscribe":
        return subscribe(ws, msg.topics || []);
      case "unsubscribe":
        return unsubscribe(ws, msg.topics || []);
      case "ping":
        return send(ws, { type: "pong", ts: Date.now() });
      case "command": {
        // Simulate the round-trip to the data logger before acknowledging.
        setTimeout(() => {
          const result = sim.applyCommand(msg.unitId, msg.key, msg.value);
          if (result.ok) audit("Parameter Updated", `User '${ME.name}' set ${result.name} to ${result.value} on unit ${msg.unitId}`);
          send(ws, { type: "ack", reqId: msg.reqId, ...result });
        }, 500 + Math.random() * 900);
        return;
      }
    }
  });
  ws.on("close", () => unsubscribe(ws, [...ws.topics]));
});

// protocol-level heartbeat: drop dead TCP connections
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

// simulation tick: coalesce every report into one batch per client per tick
setInterval(() => {
  sim.tick();
  const changed = sim.drainChanged();
  const alerts = sim.drainAlerts();
  if (!wss.clients.size) return;

  const batches = new Map(); // ws -> summaries[]
  for (const id of changed) {
    const subs = subscribers.get(`unit-summary:${id}`);
    if (subs) {
      const s = sim.summary(id);
      for (const ws of subs) {
        if (!batches.has(ws)) batches.set(ws, []);
        batches.get(ws).push(s);
      }
    }
    const detail = subscribers.get(`unit:${id}`);
    if (detail) {
      const t = sim.telemetry(id);
      for (const ws of detail) send(ws, { type: "event", topic: "unit", data: t });
    }
  }
  for (const [ws, data] of batches) send(ws, { type: "event", topic: "unit-summary", data });

  if (alerts.length) {
    const subs = subscribers.get("alerts");
    if (subs) for (const ws of subs) send(ws, { type: "event", topic: "alerts", data: alerts });
  }
}, TICK_MS);

setInterval(() => {
  const subs = subscribers.get("stats");
  if (!subs?.size) return;
  const st = sim.stats(counts());
  for (const ws of subs) send(ws, { type: "event", topic: "stats", data: st });
}, STATS_MS);

server.listen(PORT, () => {
  console.log(`[mock] ${units.length} units on ${sites.length} sites, ${sim.demo ? "demo" : "real"} sun clock`);
  console.log(`[mock] REST http://localhost:${PORT}/api   WS ws://localhost:${PORT}/ws`);
});

