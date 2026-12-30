"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { BatteryCharging, ChevronRight, CreditCard, Gauge, Server, Settings, Settings2, Siren, SlidersHorizontal } from "lucide-react";
import { ErrorBanner, Skeleton, StatusPill } from "@/components/ui/primitives";
import { useDeviceStatus, useWatchDevice } from "@/lib/realtime/hooks";
import { useIsStaff } from "@/lib/auth";
import { lastWillOffline } from "@/lib/pcs";
import { useDevice, useDeviceId } from "./data";

const TABS: { seg: string; label: string; icon: typeof CreditCard; staff?: boolean; pcs?: boolean }[] = [
  { seg: "", label: "Details", icon: CreditCard },
  { seg: "/inverters", label: "Inverters", icon: Server },
  { seg: "/parameters", label: "Parameters", icon: SlidersHorizontal },
  { seg: "/meter", label: "Energy Meter", icon: Gauge },
  { seg: "/pcs", label: "Battery PCS", icon: BatteryCharging }, // shown on every logger; empty state when no PCS
  { seg: "/control", label: "Setup and Control", icon: Settings2, staff: true },
  { seg: "/alerts", label: "Alerts", icon: Siren },
  { seg: "/settings", label: "Settings", icon: Settings },
];

export default function DataloggerLayout({ children }: { children: React.ReactNode }) {
  const id = useDeviceId();
  const pathname = usePathname();
  const staff = useIsStaff();
  const { data: device, error, mutate } = useDevice(id);
  const { status: resolved, heardAt } = useDeviceStatus(device);
  // a PCS logger whose broker Last Will is newer than its last data is offline at once
  const isPcs = (device?.pcs_units ?? 0) > 0;
  const status = isPcs && lastWillOffline(device, null, heardAt) ? "offline" : resolved;
  useWatchDevice(id); // socket pushes for this logger refresh its cards within seconds

  const base = `/dataloggers/${id}`;

  return (
    <div>
      <div className="mb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[19px] font-semibold tracking-[-0.01em]">{device ? `${device.name} Insights` : <Skeleton className="h-6 w-64" />}</h1>
          {device && <StatusPill status={status} />}
          {device?.is_hidden && <span className="rounded bg-chip px-1.5 text-[11px] font-medium text-muted">Hidden</span>}
        </div>
        <nav className="mt-0.5 flex items-center gap-1 text-[12px] text-brand-600" aria-label="Breadcrumb">
          <Link href="/dataloggers" className="hover:underline">
            Dataloggers
          </Link>
          <ChevronRight className="size-3 text-faint" />
          <span>{device?.serial_number ?? id}</span>
        </nav>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner error={error} onRetry={() => mutate()} />
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <nav className="shrink-0 rounded-lg border border-line bg-surface p-2 shadow-card lg:sticky lg:top-[68px] lg:w-[200px]">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {TABS.filter((t) => (!t.staff || staff) && (!t.pcs || isPcs)).map((t) => {
              const href = base + t.seg;
              const on = t.seg ? pathname.startsWith(href) : pathname === base;
              return (
                <li key={t.label}>
                  <Link
                    href={href}
                    className={clsx("flex items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-[12.5px] transition-colors", on ? "bg-brand-50 font-medium text-brand-600" : "text-ink/80 hover:bg-canvas")}
                  >
                    <t.icon className="size-4" />
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
