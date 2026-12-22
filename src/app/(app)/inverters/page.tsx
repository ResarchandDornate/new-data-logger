"use client";

import Link from "next/link";
import { Badge, ErrorBanner, PageHeader } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { IconTile, TILE } from "@/components/ui/IconTile";
import { Server } from "lucide-react";
import { useApi } from "@/lib/api";
import { fmtDateTime, fmtPower } from "@/lib/format";
import type { InverterModelSummary } from "@/lib/types";

export default function InvertersPage() {
  const { data, error, isLoading, mutate } = useApi<InverterModelSummary[]>("/api/inverters");

  const columns: Column<InverterModelSummary>[] = [
    {
      key: "name",
      header: "Model",
      render: (m) => (
        <span className="flex items-center gap-2.5">
          <IconTile icon={Server} color={m.hybrid ? TILE.purple : TILE.sky} size={26} />
          <Link href={`/inverters/${m.id}`} className="font-medium text-brand-600 hover:underline">
            {m.name}
          </Link>
        </span>
      ),
    },
    { key: "make", header: "Make", render: (m) => m.make },
    { key: "capacity", header: "Rated Power", render: (m) => <span className="tnum">{fmtPower(m.capacityW)}</span> },
    { key: "phase", header: "Phase", render: (m) => m.phase },
    { key: "type", header: "Type", render: (m) => <Badge tone={m.hybrid ? "purple" : "sky"}>{m.hybrid ? "Hybrid" : "Grid-Tie"}</Badge> },
    { key: "fw", header: "Firmware", render: (m) => `${m.hardware} / ${m.firmware}` },
    {
      key: "params",
      header: "Parameters",
      render: (m) => (
        <span className="flex gap-1">
          <Badge tone="blue">{m.readableCount} readable</Badge>
          <Badge tone="orange">{m.writableCount} writable</Badge>
        </span>
      ),
    },
    { key: "units", header: "Units", render: (m) => <span className="tnum">{m.units.toLocaleString("en-IN")}</span> },
    { key: "updated", header: "Last Updated At", render: (m) => <span className="whitespace-nowrap">{fmtDateTime(m.updatedAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Inverter Models" />
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable columns={columns} rows={data} rowKey={(m) => m.id} loading={isLoading} minWidth={1040} />
    </div>
  );
}
