# new-data-logger: Ornate Solar Fleet Monitor

Next.js dashboard for monitoring Ornate Solar inverters and their data loggers in real time. It is built to handle **thousands of devices** through one shared WebSocket.

## Quick start

```bash
npm install
cp .env.example .env.local   # already points at the mock server
npm run dev                  # starts Next.js (:3000) + mock backend (:8080) together
```

Open http://localhost:3000.

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server + mock backend (REST + WebSocket) |
| `npm run dev:web` | Next.js only (use with your real backend) |
| `npm run mock` | Mock backend only |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | TypeScript check |

Mock backend options:

```bash
UNITS=5000 npm run mock        # simulate a bigger fleet (default 1200)
SIM_CLOCK=real npm run mock    # follow the real sun (0 W at night); default "demo" keeps producing
```

## Screens

| Route | Screen |
| --- | --- |
| `/dashboard` | Overall statistics (units, connected/disconnected, sites, agencies, users, roles, zones) + live fleet generation, utilisation and zone connectivity |
| `/iam/users` | User management: search, role/zone filters, create / edit / delete |
| `/iam/roles` | Roles and permission matrix |
| `/zones` | Zone summary with live online ratio and power |
| `/agencies` | Distributors / EPCs: search, sort, create / edit / delete |
| `/inverters`, `/inverters/[id]` | Inverter models and their readable/writable Modbus parameter definitions (expandable rows) |
| `/sites` | Sites with zone filter and map links |
| `/units` | All units: live status, power / capacity, today's energy, last update |
| `/units/[id]` | Unit insights: KPIs, power gauge, today's power curve, monthly energy |
| `/units/[id]/parameters` | Up to 3 parameters on a mixed multi-axis chart, single date or date range |
| `/units/[id]/setup` | Setup & control: send writable parameters to the device over the socket, with ack/timeout |
| `/units/[id]/alerts`, `/alerts` | Alerts with event type, date range and read-status filters; live "new alerts" banner |
| `/audit-logs` | Audit trail of user activity |

## Real-time architecture

```
data loggers ──► backend ──(coalesce per tick)──► ONE WebSocket per browser ──► batched store ──► per-cell re-render
```

**Why it stays fast with 1,000+ (or 100,000) devices:**

1. **Subscribe only to what is on screen.** The Units list fetches a page over REST (server-side search / filter / sort / pagination), then subscribes to `unit-summary:<id>` for just the visible 20–200 rows. Traffic depends on the page size, not on the fleet size.
2. **One shared socket, ref-counted topics.** `src/lib/realtime/client.ts` diffs the topics the app wants against the topics the server has, so 100 row subscriptions become one `subscribe` frame. React StrictMode double-mounts cost nothing on the wire.
3. **Server-side coalescing.** Each tick, the backend sends one batched message per client containing every changed unit. Slow clients (`bufferedAmount` > 2 MB) skip frames instead of buffering without limit. The state is "latest wins", so the next report catches them up.
4. **Client-side batching.** `src/lib/realtime/store.ts` buffers events and applies them at most every 250 ms in one Zustand update.
5. **Fine-grained rendering.** Live table cells (`LiveDot`, `LivePower`, …) select their own unit from the store. One unit's report re-renders only its own few cells.
6. **Aggregates come from the server.** Dashboard numbers (`stats` topic, every 2 s) are computed by the backend. The browser never has to hold the whole fleet.
7. **Resilience.** The client reconnects with exponential backoff and jitter, plus an immediate retry when the network returns or the tab becomes visible. An app-level heartbeat detects half-open sockets. After a reconnect it re-subscribes automatically and the server replies with a fresh snapshot. The topbar shows the connection state.

### WebSocket protocol (`/ws`)

Client → server

```jsonc
{ "type": "subscribe",   "topics": ["stats", "alerts", "unit-summary:OS26100001", "unit:OS26100001"] }
{ "type": "unsubscribe", "topics": ["unit-summary:OS26100001"] }
{ "type": "ping" }
{ "type": "command", "reqId": "r1", "unitId": "OS26100001", "key": "active-power-limit", "value": 80 }
```

Server → client

```jsonc
{ "type": "event", "topic": "unit-summary", "data": [{ "id": "OS26100001", "online": true, "power": 2730, "todayEnergy": 8.2, "lastSeen": 1797920573620, "faults": 0 }] }
{ "type": "event", "topic": "unit",   "data": { "id": "...", "ts": 0, "online": true, "power": 0, "values": { "pv1-voltage": 231.4 } } }
{ "type": "event", "topic": "stats",  "data": { "units": 1200, "connected": 1078, "powerW": 3630000 } }
{ "type": "event", "topic": "alerts", "data": [{ "id": "...", "type": "Device Offline", "severity": "critical" }] }
{ "type": "ack", "reqId": "r1", "ok": true }
{ "type": "pong" }
```

### REST (`/api`)

`stats`, `fleet/power`, `roles`, `users` (CRUD), `zones`, `agencies` (CRUD), `inverters`, `inverters/:id`, `sites`, `units`, `units/:id`, `units/:id/telemetry`, `units/:id/history?keys=a,b,c&from&to`, `units/:id/energy?year&month`, `units/:id/controls`, `alerts`, `alerts/types`, `alerts/read`, `audit-logs`, `audit-logs/events`.

Lists accept `page`, `pageSize`, `q`, `sort`, `dir` and return `{ items, total, page, pageSize }`.

## Connecting the real backend

Point the env vars at it. The frontend only depends on the contract above.

```
NEXT_PUBLIC_API_URL=https://api.example.com
NEXT_PUBLIC_WS_URL=wss://api.example.com/ws
```

`server/` is a development mock. It is not needed in production.

## Project layout

```
server/                 mock backend (seed data, fleet simulator, REST + WS)
src/app/(app)/          pages (sidebar shell)
src/components/ui/      design system: table, filters, badges, modal, toasts, stat cards
src/components/charts/  ECharts wrapper, SVG power gauge
src/lib/realtime/       WebSocket client, batched live store, hooks
src/lib/api.ts          REST + SWR helpers
```

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, ECharts 5, Zustand, SWR.
