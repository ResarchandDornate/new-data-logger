"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Bell, LogOut, Menu } from "lucide-react";
import { useConnectionState } from "@/lib/realtime/hooks";
import { useLive } from "@/lib/realtime/store";
import { Avatar } from "@/components/ui/Avatar";
import { CURRENT_USER } from "@/lib/session";
import { fmtAgo } from "@/lib/format";

const STATE_UI = {
  open: { label: "Live", dot: "bg-green-500 live-dot", text: "text-green-700", bg: "bg-green-50 border-green-200" },
  connecting: { label: "Connecting…", dot: "bg-amber-400", text: "text-amber-700", bg: "bg-amber-50 border-amber-200" },
  reconnecting: { label: "Reconnecting…", dot: "bg-amber-400", text: "text-amber-700", bg: "bg-amber-50 border-amber-200" },
  offline: { label: "No network", dot: "bg-red-500", text: "text-red-700", bg: "bg-red-50 border-red-200" },
  idle: { label: "Connecting…", dot: "bg-faint", text: "text-muted", bg: "bg-white border-line" },
} as const;

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const state = useConnectionState();
  const ui = STATE_UI[state];

  return (
    <header className="sticky top-0 z-30 flex h-[52px] items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-6">
      <button type="button" onClick={onMenu} className="rounded-md p-1.5 hover:bg-white lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </button>
      <div className="flex-1" />
      <span
        className={clsx("hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium sm:inline-flex", ui.bg, ui.text)}
        title="Real-time connection to the monitoring server"
      >
        <span className={clsx("size-1.5 rounded-full", ui.dot)} />
        {ui.label}
      </span>
      <AlertBell />
      <UserMenu />
    </header>
  );
}

function useClickAway(onAway: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onAway();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onAway]);
  return ref;
}

function AlertBell() {
  const [open, setOpen] = useState(false);
  const count = useLive((s) => s.newAlerts);
  const latest = useLive((s) => s.latestAlerts);
  const ack = useLive((s) => s.ackAlerts);
  const ref = useClickAway(() => setOpen(false));

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          ack();
        }}
        className="relative rounded-full p-2 text-muted hover:bg-white hover:text-ink"
        aria-label={`Alerts${count ? `, ${count} new` : ""}`}
      >
        <Bell className="size-[18px]" />
        {count > 0 && (
          <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-[340px] overflow-hidden rounded-lg border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="font-semibold">Live alerts</span>
            <Link href="/alerts" onClick={() => setOpen(false)} className="text-[12px] font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="max-h-[360px] overflow-y-auto">
            {latest.length === 0 && <div className="px-4 py-8 text-center text-muted">No alerts since you opened the app.</div>}
            {latest.map((a) => (
              <Link
                key={a.id}
                href={`/units/${a.unitId}/alerts`}
                onClick={() => setOpen(false)}
                className="flex gap-3 border-b border-line/70 px-4 py-2.5 last:border-0 hover:bg-canvas"
              >
                <span
                  className={clsx(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    a.severity === "critical" ? "bg-red-500" : a.severity === "warning" ? "bg-amber-400" : "bg-green-500",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2">
                    <span className="truncate font-medium">{a.type}</span>
                    <span className="shrink-0 text-[11px] text-faint">{fmtAgo(a.ts)}</span>
                  </div>
                  <div className="truncate text-[12px] text-muted">
                    {a.unitId} · {a.siteName}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const [open, setOpen] = useState(false);
  const ref = useClickAway(() => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Account menu">
        <Avatar name={CURRENT_USER.name} tone="brand" size="md" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-60 rounded-lg border border-line bg-white p-1.5 shadow-pop">
          <div className="px-3 py-2">
            <div className="font-semibold">{CURRENT_USER.name}</div>
            <div className="text-[12px] text-muted">{CURRENT_USER.email}</div>
          </div>
          <div className="my-1 border-t border-line" />
          <button type="button" className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-red-600 hover:bg-red-50">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
