"use client";

import Link from "next/link";
import { Building2, Cpu, Factory, Users } from "lucide-react";
import { Badge, Card, ErrorBanner, PageHeader, Skeleton } from "@/components/ui/primitives";
import { ZONE_TONE } from "@/components/ui/colors";
import { useApi } from "@/lib/api";
import { useLive } from "@/lib/realtime/store";
import { fmtPower } from "@/lib/format";
import type { Zone } from "@/lib/types";

export default function ZonesPage() {
  const { data: zones, error, mutate } = useApi<Zone[]>("/api/zones");
  const live = useLive((s) => s.stats?.zones);

  return (
    <div>
      <PageHeader title="Zones" />
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(zones ?? [null, null, null, null]).map((z, i) => {
          if (!z)
            return (
              <Card key={i} className="space-y-3 p-5">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-16 w-full" />
              </Card>
            );
          const l = live?.[z.id] ?? z;
          const pct = l.units ? (l.online / l.units) * 100 : 0;
          return (
            <Card key={z.id} className="p-5">
              <div className="flex items-center gap-2">
                <Badge tone={ZONE_TONE[z.id]}>{z.name}</Badge>
                <span className="ml-auto text-[12px] text-muted">{z.states.join(", ")}</span>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-3">
                <Metric icon={Cpu} label="Units" value={l.units} href={`/units?zone=${z.id}`} />
                <Metric icon={Factory} label="Sites" value={z.sites} href={`/sites?zone=${z.id}`} />
                <Metric icon={Building2} label="Agencies" value={z.agencies} href="/agencies" />
                <Metric icon={Users} label="Users" value={z.users} href="/iam/users" />
              </div>
              <div className="mt-5">
                <div className="mb-1.5 flex justify-between text-[12px]">
                  <span className="text-muted">
                    <b className="tnum text-ink">{l.online}</b> of {l.units} units online
                  </span>
                  <span className="tnum font-medium">{fmtPower(l.powerW)} now</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-red-100">
                  <div className="h-full rounded-full bg-green-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value, href }: { icon: typeof Cpu; label: string; value: number; href: string }) {
  return (
    <Link href={href} className="rounded-md bg-canvas px-3 py-2.5 transition hover:bg-[#eceff5]">
      <Icon className="size-3.5 text-muted" />
      <div className="tnum mt-1 text-[17px] font-semibold">{value.toLocaleString("en-IN")}</div>
      <div className="text-[11.5px] text-muted">{label}</div>
    </Link>
  );
}
