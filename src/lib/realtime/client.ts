/**
 * One shared WebSocket for the whole app.
 *
 * Why it scales to thousands of data loggers:
 *  - Topic interest is reference-counted and diffed, so 100 table rows that each
 *    "subscribe" become ONE subscribe frame, and React StrictMode double-mounts
 *    cost nothing on the wire.
 *  - The server only pushes topics someone is looking at (visible rows, open unit).
 *  - Messages are dispatched by channel; the store batches them (see store.ts)
 *    so a burst of 1,000 updates causes one React render, not 1,000.
 *  - Auto-reconnect with exponential backoff + jitter; on reconnect every active
 *    topic is re-subscribed and the server replies with a fresh snapshot.
 *  - App-level heartbeat detects half-open sockets (Wi-Fi drop, sleeping laptop).
 */

export type ConnectionState = "idle" | "connecting" | "open" | "reconnecting" | "offline";

export interface ServerEvent<T = unknown> {
  type: "event";
  topic: string;
  data: T;
}

interface AckMessage {
  type: "ack";
  reqId: string;
  ok: boolean;
  error?: string;
  [k: string]: unknown;
}

type Listener = (data: unknown) => void;

const HEARTBEAT_MS = 15_000;
const STALE_MS = 40_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_BACKOFF_MS = 30_000;

export class RealtimeClient {
  private ws: WebSocket | null = null;
  private state: ConnectionState = "idle";
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private channels = new Map<string, Set<Listener>>();
  private interest = new Map<string, number>(); // topic -> refcount
  private serverTopics = new Set<string>(); // what the server currently has for us
  private flushQueued = false;
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private reqSeq = 0;
  private pending = new Map<string, { resolve: (v: AckMessage) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private started = false;

  constructor(private url: string) {}

  // ------------------------------------------------------------------ lifecycle
  start() {
    if (this.started || typeof window === "undefined") return;
    this.started = true;
    window.addEventListener("online", this.onNetworkOnline);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.open();
  }

  getState() {
    return this.state;
  }

  onStateChange(fn: (s: ConnectionState) => void) {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  private setState(s: ConnectionState) {
    if (s === this.state) return;
    this.state = s;
    this.stateListeners.forEach((fn) => fn(s));
  }

  private open() {
    this.clearReconnect();
    this.setState(this.attempt === 0 ? "connecting" : "reconnecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.lastMessageAt = Date.now();
      this.serverTopics.clear();
      this.setState("open");
      this.flush(); // re-subscribe to everything still wanted
      this.startHeartbeat();
    };
    ws.onmessage = (ev) => {
      this.lastMessageAt = Date.now();
      let msg: ServerEvent | AckMessage | { type: "pong" };
      try {
        msg = JSON.parse(typeof ev.data === "string" ? ev.data : "");
      } catch {
        return;
      }
      if (msg.type === "event") this.dispatch(msg.topic, msg.data);
      else if (msg.type === "ack") this.resolveAck(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopHeartbeat();
      this.serverTopics.clear();
      this.failPending("Connection lost");
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    this.setState(offline ? "offline" : "reconnecting");
    const base = Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.attempt);
    const delay = base / 2 + Math.random() * (base / 2); // jitter avoids thundering herd after a server restart
    this.attempt++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, delay);
  }

  private clearReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private onNetworkOnline = () => {
    if (this.state !== "open") {
      this.attempt = 0;
      this.open();
    }
  };

  private onVisibility = () => {
    // laptop wakes up: don't wait for the backoff timer
    if (document.visibilityState === "visible" && this.state !== "open" && this.state !== "connecting") {
      this.attempt = 0;
      this.open();
    }
  };

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (Date.now() - this.lastMessageAt > STALE_MS) {
        this.ws?.close(); // half-open socket: force reconnect
        return;
      }
      this.sendRaw({ type: "ping" });
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private sendRaw(msg: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ topics
  /** Declare interest in topics. Returns a disposer. Cheap to call per row. */
  subscribe(topics: string[]): () => void {
    for (const t of topics) this.interest.set(t, (this.interest.get(t) ?? 0) + 1);
    this.queueFlush();
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      for (const t of topics) {
        const n = (this.interest.get(t) ?? 1) - 1;
        if (n <= 0) this.interest.delete(t);
        else this.interest.set(t, n);
      }
      this.queueFlush();
    };
  }

  private queueFlush() {
    if (this.flushQueued) return;
    this.flushQueued = true;
    // a macrotask lets a whole React commit (mount + unmount) settle first
    setTimeout(() => {
      this.flushQueued = false;
      this.flush();
    }, 0);
  }

  private flush() {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const add: string[] = [];
    const remove: string[] = [];
    for (const t of this.interest.keys()) if (!this.serverTopics.has(t)) add.push(t);
    for (const t of this.serverTopics) if (!this.interest.has(t)) remove.push(t);
    if (remove.length && this.sendRaw({ type: "unsubscribe", topics: remove })) remove.forEach((t) => this.serverTopics.delete(t));
    if (add.length && this.sendRaw({ type: "subscribe", topics: add })) add.forEach((t) => this.serverTopics.add(t));
  }

  // ------------------------------------------------------------------ messages
  /** Listen to a message channel (e.g. "unit-summary", "stats"). */
  on<T = unknown>(channel: string, fn: (data: T) => void) {
    if (!this.channels.has(channel)) this.channels.set(channel, new Set());
    const set = this.channels.get(channel)!;
    set.add(fn as Listener);
    return () => {
      set.delete(fn as Listener);
    };
  }

  private dispatch(channel: string, data: unknown) {
    this.channels.get(channel)?.forEach((fn) => {
      try {
        fn(data);
      } catch (e) {
        console.error("[realtime] listener failed", e);
      }
    });
  }

  /** Request/response over the socket, e.g. a control command to a unit. */
  request<T extends object>(payload: object): Promise<AckMessage & T> {
    const reqId = `r${++this.reqSeq}-${Date.now()}`;
    return new Promise((resolve, reject) => {
      if (!this.sendRaw({ ...payload, reqId })) {
        reject(new Error("Not connected to the live server"));
        return;
      }
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        reject(new Error("Device did not respond in time"));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(reqId, { resolve: resolve as (v: AckMessage) => void, reject, timer });
    });
  }

  private resolveAck(msg: AckMessage) {
    const p = this.pending.get(msg.reqId);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(msg.reqId);
    p.resolve(msg);
  }

  private failPending(reason: string) {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error(reason));
    }
    this.pending.clear();
  }
}

let singleton: RealtimeClient | null = null;

export function getRealtime() {
  if (!singleton) singleton = new RealtimeClient(process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080/ws");
  return singleton;
}
