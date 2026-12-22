"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Bell, LogOut, Menu } from "lucide-react";
import { usePollMs, useSocketState } from "@/lib/realtime/hooks";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/primitives";
import { signOut, useAuth } from "@/lib/auth";
import { useApi } from "@/lib/api";
import { fmtAgo } from "@/lib/format";
import type { Faults, Overview } from "@/lib/types";

const SOCKET_UI = {
  open: { label: "Live", dot: "bg-green-500 live-dot", cls: "bg-green-50 border-green-200 text-green-700", tip: "Real-time updates are on" },
  connecting: { label: "Connecting…", dot: "bg-amber-400", cls: "bg-amber-50 border-amber-200 text-amber-700", tip: "Opening the live connection" },
  reconnecting: { label: "Reconnecting…", dot: "bg-amber-400", cls: "bg-amber-50 border-amber-200 text-amber-700", tip: "Live connection dropped, retrying. Data still refreshes every 30 s." },
  unavailable: { label: "Polling", dot: "bg-faint", cls: "bg-surface border-line text-muted", tip: "Live socket unavailable (network, or this origin is not in ALLOWED_HOSTS). Refreshing every 30 s instead." },
  offline: { label: "No network", dot: "bg-red-500", cls: "bg-red-50 border-red-200 text-red-700", tip: "Your device is offline" },
  idle: { label: "Connecting…", dot: "bg-faint", cls: "bg-surface border-line text-muted", tip: "" },
} as const;

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const state = useSocketState();
  const ui = SOCKET_UI[state];
  return (
    <header className="sticky top-0 z-30 flex h-[52px] items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-6">
      <button type="button" onClick={onMenu} className="rounded-md p-1.5 hover:bg-surface lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </button>
      <div className="flex-1" />
      <span className={clsx("hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium sm:inline-flex", ui.cls)} title={ui.tip}>
        <span className={clsx("size-1.5 rounded-full", ui.dot)} />
        {ui.label}
      </span>
      <FaultBell />
      <UserMenu />
    </header>
  );
}

function useClickAway(onAway: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onAway();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onAway]);
  return ref;
}

function FaultBell() {
  const [open, setOpen] = useState(false);
  const poll = usePollMs();
  const { data: ov } = useApi<Overview>("/devices/devices/overview/", { refreshInterval: poll });
  const { data: faults } = useApi<Faults>(open ? "/devices/devices/faults/?limit=20" : null);
  const ref = useClickAway(() => setOpen(false));
  const count = ov?.active_faults ?? 0;

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="relative rounded-full p-2 text-muted hover:bg-surface hover:text-ink" aria-label={`Active faults: ${count}`}>
        <Bell className="size-[18px]" />
        {count > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">{count > 99 ? "99+" : count}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-[340px] overflow-hidden rounded-lg border border-line bg-surface shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="font-semibold">Active faults</span>
            <Link href="/alerts" onClick={() => setOpen(false)} className="text-[12px] font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="max-h-[360px] overflow-y-auto">
            {!faults && <div className="px-4 py-8 text-center text-muted">Loading…</div>}
            {faults && faults.live.length === 0 && <div className="px-4 py-8 text-center text-muted">No active faults across the fleet.</div>}
            {faults?.live.slice(0, 30).map((f, i) => (
              <Link key={`${f.device_id}-${f.unit_id}-${i}`} href={`/dataloggers/${f.device_id}/alerts`} onClick={() => setOpen(false)} className="flex gap-3 border-b border-line/70 px-4 py-2.5 last:border-0 hover:bg-canvas">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-red-500" />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2">
                    <span className="truncate font-medium">{f.fault ?? f.fault_hex ?? "Hardware fault"}</span>
                    <span className="shrink-0 text-[11px] text-faint">{fmtAgo(f.timestamp)}</span>
                  </div>
                  <div className="truncate text-[12px] text-muted">
                    {f.device_name} · {f.serial_number}
                    {f.unit_id ? ` · Inverter ${f.unit_id}` : ""}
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
  const user = useAuth((s) => s.user);
  const ref = useClickAway(() => setOpen(false));
  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Account menu">
        <Avatar name={user.name || user.email} tone="brand" size="md" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-64 rounded-lg border border-line bg-surface p-1.5 shadow-pop">
          <div className="px-3 py-2">
            <div className="font-semibold">{user.name || user.email.split("@")[0]}</div>
            <div className="text-[12px] text-muted">{user.email}</div>
            <div className="mt-2 flex gap-1">
              <Badge tone="blue">{user.role}</Badge>
              {user.is_staff && <Badge tone="brand">Staff</Badge>}
            </div>
          </div>
          <div className="my-1 border-t border-line" />
          <button type="button" onClick={() => signOut()} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-red-600 hover:bg-red-50">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
