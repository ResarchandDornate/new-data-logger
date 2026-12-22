"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import clsx from "clsx";
import { ChevronRight, CreditCard, SlidersHorizontal, Siren, Settings2 } from "lucide-react";
import { ErrorBanner, Skeleton, StatusPill } from "@/components/ui/primitives";
import { useSubscription, useUnitLive } from "@/lib/realtime/hooks";
import { useUnit } from "./useUnit";

const TABS = [
  { seg: "", label: "Details", icon: CreditCard },
  { seg: "/parameters", label: "Parameters", icon: SlidersHorizontal },
  { seg: "/setup", label: "Setup and Control", icon: Settings2 },
  { seg: "/alerts", label: "Alerts", icon: Siren },
];

export default function UnitLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const { data: unit, error, mutate } = useUnit(id);
  const live = useUnitLive(id, unit?.live);

  // full telemetry + compact status for this one unit while any tab is open
  useSubscription([`unit:${id}`, `unit-summary:${id}`]);

  const base = `/units/${id}`;

  return (
    <div>
      <div className="mb-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[19px] font-semibold tracking-[-0.01em]">{id} Insights</h1>
          {live ? <StatusPill online={live.online} /> : <Skeleton className="h-5 w-16 rounded-full" />}
        </div>
        <nav className="mt-0.5 flex items-center gap-1 text-[12px] text-brand-600" aria-label="Breadcrumb">
          <Link href="/units" className="hover:underline">
            Units
          </Link>
          <ChevronRight className="size-3 text-faint" />
          <span>{id}</span>
        </nav>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner error={error} onRetry={() => mutate()} />
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <nav className="shrink-0 rounded-lg border border-line bg-white p-2 shadow-card lg:sticky lg:top-[68px] lg:w-[200px]">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {TABS.map((t) => {
              const href = base + t.seg;
              const on = t.seg ? pathname.startsWith(href) : pathname === base;
              return (
                <li key={t.label}>
                  <Link
                    href={href}
                    className={clsx(
                      "flex items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-[12.5px] transition-colors",
                      on ? "bg-brand-50 font-medium text-brand-600" : "text-ink/80 hover:bg-canvas",
                    )}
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
