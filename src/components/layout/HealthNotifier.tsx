"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { dismissToast, showToast, type ToastAction, type ToastKind } from "@/components/ui/Toaster";
import { useSocketState } from "@/lib/realtime/hooks";
import type { SocketState } from "@/lib/realtime/socket";
import { fmtAgo, fmtShortDate, fmtTime, toMs } from "@/lib/format";
import { HEALTH_FAIL_STREAK, HEALTH_REPOP_MS, healthDeviceHref, healthDeviceLabel, isBackendDown, isHealthIssue, useSystemHealth, type HealthResult } from "@/lib/health";
import type { HealthDevice } from "@/lib/types";

/**
 * Connection-health pop-ups: "which logger has a problem, and is it the logger or us?"
 *
 * Every HEALTH_REPOP_MS (an independent timer reading the latest poll result) the current
 * issues are re-shown as sticky toasts with STABLE ids, so a tick updates a toast in place
 * instead of stacking a copy, and a toast the user closed comes back on the next tick:
 * that re-pop is the requested behaviour. "Snooze 15 min" silences one (sessionStorage,
 * so it ends with the tab).
 *
 *  - server: HEALTH_FAIL_STREAK health polls in a row got no response / a 5xx (one blip is
 *    not an outage), or the live socket (after it had been open) has been down > 40 s while
 *    HTTP works. The topbar "Live" pill shows the socket
 *    state but there is no banner, so this toast is the only alarm.
 *  - pipeline: one toast per pipeline issue (MQTT worker / broker / HiveMQ bridge / server
 *    internet / ingest queue). Devices tagged pipeline_down are folded into it.
 *  - devices: one toast per logger; above 4, the 3 most important + "+N more".
 * Endpoint missing (404, backend not deployed) or throttled: silent, polled every 60 s.
 */

const SNOOZE_KEY = "hw-health-snooze";
const SNOOZE_MS = 15 * 60_000;
/** socket down this long (after having been open) before it counts as "server lost" */
const WS_GRACE_MS = 40_000;
/** after an HTTP outage ends the socket may sit out its reconnect backoff (max 60 s) */
const WS_RECOVERY_GRACE_MS = WS_GRACE_MS + 60_000;
const DEVICE_SUMMARY_THRESHOLD = 4;
const MAX_DEVICE_TOASTS = 3;
const RECOVERY_MS = 6000;

const BACKEND_ID = "health-backend";
const SUMMARY_ID = "health-dev-more";
const deviceToastId = (id: number) => `health-dev-${id}`;
const pipeToastId = (code: string) => `health-pipe-${code}`;
/**
 * Pipeline codes that are stages of one problem. A code turning into another of its family
 * (queue_backlog -> queue_stalled, bridge_down -> cloud_unreachable) is not a recovery.
 */
const PIPE_FAMILY: Record<string, string> = {
  queue_backlog: "queue",
  queue_stalled: "queue",
  mqtt_worker_down: "ingest",
  broker_disconnected: "ingest",
  bridge_down: "ingest",
  cloud_unreachable: "ingest",
};
const pipeFamily = (code: string) => PIPE_FAMILY[code] ?? (code.startsWith("queue_") ? "queue" : code);

/** lower = more important: picks which 3 loggers get their own toast, stable between ticks */
const CODE_RANK: Record<string, number> = { pipeline_down: 0, logger_offline: 1, no_contact: 2, never_connected: 3, pcs_unreachable: 4, units_not_answering: 5 };
/** error = server / MQTT side, warning = the logger is not reaching us, info = what is behind the logger */
const CODE_TONE: Record<string, ToastKind> = {
  pipeline_down: "error",
  logger_offline: "warning",
  no_contact: "warning",
  never_connected: "warning",
  pcs_unreachable: "info",
  units_not_answering: "info",
};
/** pipeline codes that stop data (backend "down"); queue_backlog / redis_unreachable only delay it or hide its state */
const PIPELINE_DOWN_CODES = new Set(["mqtt_worker_down", "broker_disconnected", "bridge_down", "cloud_unreachable", "queue_stalled"]);
const RECOVERY_TEXT: Record<string, string> = { units_not_answering: "inverters answering again", pcs_unreachable: "PCS reachable again" };
const SOCKET_DOWN: SocketState[] = ["reconnecting", "unavailable", "offline"];

// ------------------------------------------------------------------ snooze (sessionStorage)
function readSnoozes(): Record<string, number> {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(SNOOZE_KEY) || "{}") as Record<string, number>;
    const now = Date.now();
    const live: Record<string, number> = {};
    for (const [id, until] of Object.entries(raw ?? {})) if (Number(until) > now) live[id] = Number(until);
    return live;
  } catch {
    return {};
  }
}

function snooze(id: string) {
  try {
    window.sessionStorage.setItem(SNOOZE_KEY, JSON.stringify({ ...readSnoozes(), [id]: Date.now() + SNOOZE_MS }));
  } catch {
    /* storage blocked: the toast still closes, it just re-pops */
  }
}

// ------------------------------------------------------------------ formatting
function sinceText(ts: string | number | null | undefined, now: number) {
  const ms = toMs(ts);
  if (ms == null) return null;
  const today = new Date(ms).toDateString() === new Date(now).toDateString();
  return `Since ${today ? "" : fmtShortDate(ms) + ", "}${fmtTime(ms)} (${fmtAgo(ms, now)})`;
}

function listNames(devices: HealthDevice[], max = 3) {
  const names = devices.slice(0, max).map(healthDeviceLabel);
  const rest = devices.length - names.length;
  return rest > 0 ? `${names.join(", ")} +${rest} more` : names.join(", ");
}

function Lines({ lines }: { lines: (string | null | undefined)[] }) {
  return (
    <>
      {lines.filter(Boolean).map((l, i) => (
        <span key={i} className="block">
          {l}
        </span>
      ))}
    </>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function HealthNotifier() {
  const router = useRouter();
  const { data: result } = useSystemHealth();
  const socketState = useSocketState();

  const latest = useRef<{ result?: HealthResult; socketState: SocketState }>({ socketState });
  const routerRef = useRef(router);
  const socketEverOpen = useRef(false);
  const socketDownSince = useRef<number | null>(null);
  const socketGraceMs = useRef(WS_GRACE_MS);
  const restartSocketGrace = useRef(false);
  const backendSince = useRef<number | null>(null);
  /** true only while the "server lost" toast is actually on screen (not snoozed) */
  const backendShown = useRef(false);
  /** consecutive failed polls, counted once per poll result (HealthResult.at) */
  const failStreak = useRef<{ at: number; n: number; since: number | null }>({ at: 0, n: 0, since: null });
  /** every toast id this component has on screen */
  const displayed = useRef(new Set<string>());
  /** issues from the last good answer: toast id -> what to say when it clears */
  const active = useRef(new Map<string, { kind: "device" | "pipe"; label: string; code: string }>());

  useEffect(() => {
    routerRef.current = router;
    latest.current = { result, socketState };
  });

  useEffect(() => {
    if (socketState === "open") {
      socketEverOpen.current = true;
      socketDownSince.current = null;
      socketGraceMs.current = WS_GRACE_MS;
    } else if (SOCKET_DOWN.includes(socketState) && socketEverOpen.current) {
      socketDownSince.current ??= Date.now();
    }
  }, [socketState]);

  const show = useCallback((kind: ToastKind, id: string, title: string, lines: (string | null | undefined)[], href?: string) => {
    const actions: ToastAction[] = [];
    // View keeps the toast open: the problem is still there, closing would only re-pop it
    if (href) actions.push({ label: "View", primary: true, onClick: () => routerRef.current.push(href) });
    actions.push({
      label: "Snooze 15 min",
      onClick: () => {
        snooze(id);
        dismissToast(id);
        displayed.current.delete(id);
      },
    });
    showToast({ id, kind, title, body: <Lines lines={lines} />, actions, duration: null });
    displayed.current.add(id);
  }, []);

  const hide = useCallback((id: string) => {
    if (!displayed.current.delete(id)) return;
    dismissToast(id);
  }, []);

  const sync = useCallback(() => {
    const { result: r, socketState: sock } = latest.current;
    const now = Date.now();
    const snoozes = readSnoozes();

    // ---- server: N failed polls in a row, or live socket down > 40 s while HTTP works ----
    if (r && r.at !== failStreak.current.at) {
      const f = failStreak.current;
      failStreak.current = isBackendDown(r) ? { at: r.at, n: f.n + 1, since: f.since ?? r.at } : { at: r.at, n: 0, since: null };
    }
    const httpDown = failStreak.current.n >= HEALTH_FAIL_STREAK;
    if (httpDown) restartSocketGrace.current = true;
    else if (restartSocketGrace.current && r) {
      // reachable again: give the socket time to leave its reconnect backoff
      restartSocketGrace.current = false;
      const open = sock === "open";
      socketDownSince.current = open || !socketEverOpen.current ? null : now;
      socketGraceMs.current = open ? WS_GRACE_MS : WS_RECOVERY_GRACE_MS;
    }
    const wsDown = !httpDown && socketDownSince.current != null && now - socketDownSince.current > socketGraceMs.current;
    if (httpDown || wsDown) {
      backendSince.current ??= httpDown ? (failStreak.current.since ?? now) : socketDownSince.current;
      if (snoozes[BACKEND_ID]) {
        // snoozed: no toast now, and so no "restored" toast later for an outage the user silenced
        hide(BACKEND_ID);
        backendShown.current = false;
      } else {
        const browserOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        const status = r && !r.ok ? r.status : 0;
        show(
          "error",
          BACKEND_ID,
          browserOffline ? "This computer is offline" : httpDown ? "Server connection lost" : "Live connection to server lost",
          [
            browserOffline
              ? "No network on this computer. Device status on screen may be out of date."
              : httpDown
                ? status > 0
                  ? `The server answered with an error (HTTP ${status}). Device status on screen may be out of date.`
                  : "The Hopewind server is not answering. Device status on screen may be out of date."
                : "Live updates stopped; pages fall back to periodic refresh.",
            sinceText(backendSince.current, now),
          ],
        );
        backendShown.current = true;
      }
    } else {
      if (backendShown.current) {
        hide(BACKEND_ID);
        showToast({ id: `${BACKEND_ID}-ok`, kind: "success", title: "Server connection restored", duration: RECOVERY_MS });
      }
      backendShown.current = false;
      backendSince.current = null;
    }

    // Device / pipeline toasts only from a good answer. After a failed poll the data is
    // stale: leave those toasts as they are. 404 (not deployed) etc. never shows anything.
    if (!r || !r.ok) return;
    const { pipeline, devices } = r.data;
    const issues = Array.isArray(pipeline?.issues) ? pipeline.issues : [];
    const byId = new Map(devices.map((d) => [d.id, d]));
    const next = new Map<string, { kind: "device" | "pipe"; label: string; code: string }>();
    const wanted = new Set<string>();

    // ---- pipeline (MQTT worker / broker / HiveMQ bridge / server internet / queue) ----
    // N copies of "Server not receiving data" would bury everything else, and the point is
    // that it is NOT those loggers' WiFi: they are listed inside the pipeline toast instead.
    const victims = devices.filter((d) => isHealthIssue(d) && d.code === "pipeline_down");
    const fold = issues.length > 0;
    for (const issue of issues) {
      if (!issue?.code) continue;
      const id = pipeToastId(issue.code);
      const title = issue.title || "Data pipeline issue";
      next.set(id, { kind: "pipe", label: title, code: issue.code });
      if (snoozes[id]) continue;
      wanted.add(id);
      show(PIPELINE_DOWN_CODES.has(issue.code) ? "error" : "warning", id, title, [
        issue.detail,
        victims.length ? `Affects ${plural(victims.length, "logger")}: ${listNames(victims)}` : null,
        sinceText(issue.since, now),
      ]);
    }

    // ---- devices ----
    const deviceIssues = devices
      .filter((d) => isHealthIssue(d) && !(fold && d.code === "pipeline_down"))
      .sort((a, b) => (CODE_RANK[a.code] ?? 9) - (CODE_RANK[b.code] ?? 9) || a.id - b.id);
    for (const d of deviceIssues) next.set(deviceToastId(d.id), { kind: "device", label: healthDeviceLabel(d), code: d.code });

    const unsnoozed = deviceIssues.filter((d) => !snoozes[deviceToastId(d.id)]);
    const own = unsnoozed.length > DEVICE_SUMMARY_THRESHOLD ? unsnoozed.slice(0, MAX_DEVICE_TOASTS) : unsnoozed;
    const overflow = unsnoozed.slice(own.length);
    for (const d of own) {
      const id = deviceToastId(d.id);
      wanted.add(id);
      show(CODE_TONE[d.code] ?? "warning", id, `${healthDeviceLabel(d)}: ${d.title || "Connection issue"}`, [d.detail, sinceText(d.since ?? d.last_contact_at, now)], healthDeviceHref(d));
      dismissToast(`${id}-ok`); // a stale "back online" must not sit beside its new issue
    }
    if (overflow.length && !snoozes[SUMMARY_ID]) {
      wanted.add(SUMMARY_ID);
      show("warning", SUMMARY_ID, `+${plural(overflow.length, "more logger")} with issues`, [listNames(overflow, 4)], "/dataloggers");
    }

    // ---- close what is no longer wanted; announce real recoveries once ----
    for (const id of Array.from(displayed.current)) if (id !== BACKEND_ID && !wanted.has(id)) hide(id);
    const pipeFamiliesNow = new Set(Array.from(next.values(), (n) => (n.kind === "pipe" ? pipeFamily(n.code) : null)));
    for (const [id, prev] of active.current) {
      if (next.has(id)) continue;
      // snoozed: the user chose not to hear about this one, its recovery included
      if (snoozes[id]) continue;
      if (prev.kind === "device") {
        const d = byId.get(Number(id.slice("health-dev-".length)));
        // only a logger that is present and OK has recovered (not one folded into a pipeline issue, or removed)
        if (!d || isHealthIssue(d)) continue;
        showToast({ id: `${id}-ok`, kind: "success", title: `${prev.label} ${RECOVERY_TEXT[prev.code] ?? "back online"}`, duration: RECOVERY_MS });
      } else {
        // a code that turned into another stage of the same problem has not been resolved
        if (pipeFamiliesNow.has(pipeFamily(prev.code))) continue;
        showToast({ id: `${id}-ok`, kind: "success", title: `${prev.label}: resolved`, duration: RECOVERY_MS });
      }
    }
    active.current = next;
  }, [hide, show]);

  // on every new poll result / socket change, and on an independent clock (re-pop closed
  // toasts, socket rule) that keeps running even if a poll hangs
  useEffect(sync, [sync, result, socketState]);
  useEffect(() => {
    const t = setInterval(sync, HEALTH_REPOP_MS);
    return () => clearInterval(t);
  }, [sync]);

  // sign-out unmounts the app shell: take every health toast with it
  useEffect(() => {
    const shown = displayed.current;
    return () => {
      for (const id of shown) dismissToast(id);
      shown.clear();
    };
  }, []);

  return null;
}
