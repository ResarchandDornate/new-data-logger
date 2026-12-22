"use client";

/**
 * Hopewind live socket: wss://…/ws/devices/data/?token=<access>
 *
 *  - one socket per tab, opened after login, closed on logout
 *  - JWT in the query string (browsers can't set headers on a socket)
 *  - close code 4401 = token rejected -> refresh once, then reconnect or sign out
 *  - exponential backoff with jitter; immediate retry when the network or the tab comes back
 *  - app-level ping every 25 s; a silent socket for 70 s is treated as dead
 *
 * A 403 during the handshake (origin not in ALLOWED_HOSTS) is indistinguishable
 * from a network error in the browser, so repeated failures before the first
 * successful open are reported as "unavailable" and the UI falls back to polling.
 */

import { WS_URL } from "@/lib/env";
import { authExpired, refreshTokens, tokens } from "@/lib/auth-tokens";
import type { LivePayload } from "@/lib/types";

export type SocketState = "idle" | "connecting" | "open" | "reconnecting" | "unavailable" | "offline";
type Listener = (rows: LivePayload[], kind: "latest_data" | "real_time_update") => void;

const PING_MS = 25_000;
const STALE_MS = 70_000;
const MAX_BACKOFF = 60_000;

class HopewindSocket {
  private ws: WebSocket | null = null;
  private state: SocketState = "idle";
  private stateListeners = new Set<(s: SocketState) => void>();
  private listeners = new Set<Listener>();
  private attempt = 0;
  private everOpened = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private running = false;
  lastMessageTime: number | null = null;

  start() {
    if (this.running || typeof window === "undefined") return;
    this.running = true;
    window.addEventListener("online", this.wake);
    document.addEventListener("visibilitychange", this.onVisible);
    this.open();
  }

  stop() {
    this.running = false;
    window.removeEventListener("online", this.wake);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.clearTimers();
    const ws = this.ws;
    this.ws = null;
    ws?.close(1000, "logout");
    this.attempt = 0;
    this.setState("idle");
  }

  getState() {
    return this.state;
  }
  onState(fn: (s: SocketState) => void) {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  }
  onDevices(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  requestLatest() {
    this.send({ type: "get_latest_data" });
  }

  private setState(s: SocketState) {
    if (s === this.state) return;
    this.state = s;
    this.stateListeners.forEach((fn) => fn(s));
  }

  private send(msg: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private open() {
    if (!this.running) return;
    this.clearTimers();
    const token = tokens.access;
    if (!token) {
      this.setState("idle");
      return;
    }
    this.setState(this.attempt === 0 ? "connecting" : this.everOpened || this.attempt < 4 ? "reconnecting" : "unavailable");
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${WS_URL}${WS_URL.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.everOpened = true;
      this.lastMessageAt = Date.now();
      this.setState("open");
      this.pingTimer = setInterval(() => {
        if (Date.now() - this.lastMessageAt > STALE_MS) ws.close(4000, "stale");
        else this.send({ type: "ping" });
      }, PING_MS);
    };

    ws.onmessage = (ev) => {
      this.lastMessageAt = Date.now();
      let msg: { type?: string; data?: unknown; message?: string };
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if ((msg.type === "latest_data" || msg.type === "real_time_update") && Array.isArray(msg.data)) {
        this.lastMessageTime = Date.now();
        const rows = msg.data as LivePayload[];
        this.listeners.forEach((fn) => fn(rows, msg.type as "latest_data" | "real_time_update"));
      } else if (msg.type === "error") {
        console.warn("[hopewind ws]", msg.message ?? msg);
      }
    };

    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.clearTimers();
      if (!this.running) return;
      if (ev.code === 4401) {
        // token rejected: refresh once, otherwise the session is over
        refreshTokens().then((ok) => (ok ? this.open() : authExpired()));
        return;
      }
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || !this.running) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) this.setState("offline");
    else this.setState(this.everOpened || this.attempt < 3 ? "reconnecting" : "unavailable");
    const base = Math.min(MAX_BACKOFF, 1000 * 2 ** this.attempt);
    const delay = base / 2 + Math.random() * (base / 2);
    this.attempt++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, delay);
  }

  private clearTimers() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.reconnectTimer = null;
    this.pingTimer = null;
  }

  private wake = () => {
    if (this.running && this.state !== "open" && this.state !== "connecting") {
      this.attempt = 0;
      this.open();
    }
  };
  private onVisible = () => {
    if (document.visibilityState === "visible") this.wake();
  };
}

export const socket = new HopewindSocket();
