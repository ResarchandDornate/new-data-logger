# new-data-logger: Ornate Solar × Hopewind Monitor

Next.js frontend for the **Hopewind** datalogger and inverter monitoring backend (`https://hopewind-api.unityess.cloud`). The layout follows the reference dashboard (sidebar, stat cards, Insights pages) with Ornate Solar branding. It is designed to stay fast with **1,000+ dataloggers**.

## Quick start

```bash
npm install
cp .env.example .env.local     # points at the production Hopewind API
npm run dev                    # http://localhost:3000
```

Sign in with your Hopewind account. The backend accepts browser requests only from allow-listed origins. Today that means `http://localhost:3000` and `http://localhost:3016`, so run the dev server on one of those ports. If 3000 is taken (`EADDRINUSE`), use `npm run dev:3016`. Any other port, or a deployed domain, must first be added to the backend; see [Deploying](#deploying).

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server on :3000 |
| `npm run dev:3016` | Dev server on :3016 (also allow-listed), for when :3000 is busy |
| `npm run build` / `npm start` | Production build / serve on :3000 |
| `npm run typecheck` | TypeScript check |

## Screens → endpoints

| Screen | Route | Hopewind endpoints |
| --- | --- | --- |
| Sign in, OTP, forgot password | `/login` | `auth/signin/`, `auth/verify-otp/`, `auth/send-otp/`, `auth/reset-password/` |
| Session restore | every page | `auth/me/`; `token/refresh/` on 401 |
| Dashboard | `/dashboard` | `overview/`, `generation/`, `energy_summary/`, `comparison/` |
| Dataloggers list | `/dataloggers` | `devices/` (search, ordering, manufacturer filter, 100/page) + `fleet-summary/` |
| New datalogger | modal on the list | `POST devices/` |
| Logger Insights: Details | `/dataloggers/[id]` | `devices/{id}/`, `site-summary/`, `units/`, `generation/?device=`, `energy_summary/?device=` |
| Inverters (+ rename) | `/dataloggers/[id]/inverters` | `units/`, `PATCH units/{n}/rename/` |
| Single inverter | `/dataloggers/[id]/inverters/[n]` | `units/`, `readings/?device&inverter_id` (strings, MPPT, per-phase), `generation/`, `energy_summary/` |
| Parameters (mixed chart, CSV) | `/dataloggers/[id]/parameters` | `readings/?device&inverter_id&date` or `start/end`, `interval=15`, `page_size=5000` |
| Energy meter | `/dataloggers/[id]/meter` | `meter/?range=` |
| Setup and Control (staff) | `/dataloggers/[id]/control` | `POST units/{n}/command/` (start / shutdown / reset), `commands/` |
| Logger alerts | `/dataloggers/[id]/alerts` | `site-summary/` (active), `faults/` (history, filtered) |
| Logger settings / hide | `/dataloggers/[id]/settings` | `PATCH devices/{id}/` (incl. `is_hidden`) |
| Alerts | `/alerts` | `faults/?limit=` |
| Manufacturers | `/manufacturers` | `manufacturers/` list, `POST`, `PATCH` |
| Users | `/iam/users` | `auth/fetch-user/?role=` (read-only) |
| Firmware OTA (staff) | `/firmware`, `/firmware/campaigns/[id]` | `ota/releases/` (+ multipart upload, downloads), `ota/campaigns/` (+ pause / resume / cancel / retry-failed, job events) |

Staff-only screens (inverter control, firmware) are hidden unless `auth/me/` returns `is_staff: true`. The backend enforces this as well.

## How the API rules are handled

- **Trailing slash:** every path in the code ends in `/` before the query string.
- **Decimal strings:** `devices/` and `readings/` return `"7623.00"`. Values go through `num()` in `src/lib/format.ts`.
- **`null` is "not reported", not zero:** it is shown as `—`. Charts break the line rather than drawing a 0.
- **Timestamps:** both IST `+05:30` and UTC `Z` are parsed by offset and displayed in the viewer's local time.
- **Pagination:** `devices/` is fixed at 100 per page, so the table pages on the server. The OTA device picker follows `next` to load every logger.
- **Rollups:** site power and energy come from `fleet-summary/` and `site-summary/`, which sum over inverters. The app never re-aggregates raw readings.
- **Hidden loggers:** the backend never deletes a logger; Settings hides it via `is_hidden`.
- **Broken `hourly_energy/`:** not used. Charts use `generation/` and `energy_summary/` instead.
- **Inverter commands:** a confirm dialog before every command, plus typing the inverter name for Shutdown. The request sends `confirm: true`. 400/403/404/409/502/503 are each explained in plain words. History is polled every 2 s while a command is pending.

## Auth

`src/lib/auth-tokens.ts`, `src/lib/auth.ts`, `src/lib/api.ts`

- Tokens are stored in `localStorage` (`hw_access`, `hw_refresh`), as the reference client does.
- Every request sends `Authorization: Bearer <access>`.
- On a **401**, the client calls `token/refresh/` once and retries the request. Refresh is **single-flight**: the backend rotates and blacklists refresh tokens, so ten parallel 401s must not trigger ten refresh calls.
- If the refresh fails, the user is sent to `/login?next=…&reason=expired`.

## Real-time with 1,000+ dataloggers

`src/lib/realtime/`

The socket (`wss://…/ws/devices/data/?token=<access>`) pushes **one reading per logger, not a site total**. The app therefore uses it as the backend guide recommends:

1. **Status.** Each push updates that logger's status dot and "last heard" time immediately, batched into one state update every 300 ms.
2. **Change signal.** Each push triggers a re-fetch of the rollup endpoints, throttled:
   - `overview/`, `fleet-summary/` and `faults/` at most every 15 s;
   - the open logger's `site-summary/`, `units/` and detail at most every 8 s.

   So 1,000 loggers reporting every 30 s cause only a few requests a minute, not thousands.
3. **Fallback polling.** It runs every 60 s while the socket is up and every 30 s when it isn't, so the screens keep updating even if the socket is blocked.
4. **Resilience:**
   - reconnects with exponential backoff and jitter;
   - retries at once when the network returns or the tab becomes visible;
   - sends a ping every 25 s and treats 70 s of silence as a dead socket;
   - on close code **4401** (token rejected) it refreshes the token once, then reconnects or signs out.
5. **Connection pill.** The top bar shows `Live`, `Reconnecting…`, or `Polling`. `Polling` means the socket keeps failing, usually because the page's origin is not in `ALLOWED_HOSTS` (a 403 at the handshake looks like a network error in the browser).

Lists render only the current page (100 rows), and live cells re-render on their own. Charts use ECharts (canvas) with LTTB down-sampling.

## Deploying

1. Build with the production env:

   ```
   NEXT_PUBLIC_API_URL=https://hopewind-api.unityess.cloud/api
   NEXT_PUBLIC_WS_URL=wss://hopewind-api.unityess.cloud/ws/devices/data/
   npm run build && npm start
   ```

2. On the backend, add the frontend's origin to `~/portals/docker-compose.yml` → `hopewind-api` → environment:
   - `CORS_ALLOWED_ORIGINS` (needed for REST), e.g. `https://monitor.example.com`;
   - `ALLOWED_HOSTS` (needed for the WebSocket), e.g. `monitor.example.com`.

3. Restart only the API service: `docker compose up -d --no-deps hopewind-api`.

## Project layout

```
src/app/login/                   sign in / OTP / reset
src/app/(app)/                   authenticated screens (AuthGate + socket + shell)
src/components/ui/               table, filters, badges, modal, toasts, stat cards
src/components/charts/           ECharts wrapper, generation & energy cards, SVG gauge
src/components/devices|alerts|ota/  feature components
src/lib/api.ts                   fetch client, refresh-and-retry, SWR helpers
src/lib/auth*.ts                 tokens, session, sign-in flows
src/lib/realtime/                socket client, live store, throttled re-fetch
src/lib/types.ts                 Hopewind response types
```

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, ECharts 5, SWR, Zustand.
