"use client";

import { Suspense, memo, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { MapPin, Radio } from "lucide-react";
import { ErrorBanner, PageHeader, SearchInput, Segmented, StatusDot } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { ZONE_NAME } from "@/components/ui/colors";
import { qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { useConnectionState, useLiveUnits, useUnitLive } from "@/lib/realtime/hooks";
import { useLive } from "@/lib/realtime/store";
import { fmtDateTime, powerParts } from "@/lib/format";
import type { Agency, InverterModelSummary, Paged, Unit, UnitSummary } from "@/lib/types";

const ZONE_OPTIONS = Object.entries(ZONE_NAME).map(([value, label]) => ({ value, label }));
type Status = "all" | "online" | "offline";

export default function UnitsPage() {
  return (
    <Suspense>
      <Units />
    </Suspense>
  );
}

function Units() {
  const params = useSearchParams();
  const t = useTableState({ key: "lastSeen", dir: "desc" });
  const [status, setStatus] = useState<Status>((params.get("status") as Status) || "all");
  const [agency, setAgency] = useState<string[]>(params.get("agency") ? [params.get("agency")!] : []);
  const [zone, setZone] = useState<string[]>(params.get("zone") ? [params.get("zone")!] : []);
  const [model, setModel] = useState<string[]>([]);
  const [hidden, toggleCol] = useHiddenColumns("units");
  const conn = useConnectionState();

  const { data: agencies } = useApi<Paged<Agency>>("/api/agencies?pageSize=500");
  const { data: models } = useApi<InverterModelSummary[]>("/api/inverters");
  const stats = useLive((s) => s.stats);

  const sortIsLive = t.sort?.key === "power" || t.sort?.key === "lastSeen" || t.sort?.key === "status";
  const { data, error, isLoading, mutate } = useApi<Paged<Unit>>(
    `/api/units${qs({ ...t.query, status: status === "all" ? null : status, agency: agency[0], zone: zone[0], model: model[0] })}`,
    // values update in place over the socket; re-fetch occasionally so ordering by live fields stays honest
    { refreshInterval: sortIsLive ? 30_000 : 0 },
  );

  // subscribe to exactly the rows on screen
  const ids = useMemo(() => data?.items.map((u) => u.id) ?? [], [data]);
  useLiveUnits(ids);

  const reset = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    t.setPage(1);
  };

  const columns: Column<Unit>[] = [
    { key: "status", header: "", sortKey: "status", hideable: false, width: 34, render: (u) => <LiveDot id={u.id} fallback={u.live} /> },
    {
      key: "id",
      header: "Unit",
      sortKey: "id",
      hideable: false,
      render: (u) => (
        <Link href={`/units/${u.id}`} className="font-medium text-brand-600 hover:underline">
          {u.id}
        </Link>
      ),
    },
    {
      key: "site",
      header: "Site",
      sortKey: "site",
      render: (u) => (
        <Link href={`/sites?q=${encodeURIComponent(u.siteName)}`} className="whitespace-nowrap text-brand-600 hover:underline">
          {u.siteName}
        </Link>
      ),
    },
    { key: "city", header: "City", render: (u) => u.city },
    { key: "agency", header: "Agency", sortKey: "agency", className: "whitespace-nowrap", render: (u) => u.agencyName },
    { key: "model", header: "Model", sortKey: "model", className: "whitespace-nowrap", render: (u) => u.modelName },
    { key: "power", header: "Power / Capacity", sortKey: "power", render: (u) => <LivePower id={u.id} fallback={u.live} capacityW={u.capacityW} /> },
    { key: "energy", header: "Today", render: (u) => <LiveEnergy id={u.id} fallback={u.live} /> },
    { key: "lastSeen", header: "Last Updated", sortKey: "lastSeen", render: (u) => <LiveLastSeen id={u.id} fallback={u.live} /> },
    {
      key: "map",
      header: "",
      hideable: false,
      width: 44,
      render: (u) => (
        <a href={`https://www.google.com/maps?q=${u.lat},${u.lng}`} target="_blank" rel="noreferrer" className="text-green-600 hover:text-green-700" aria-label={`Show ${u.id} on a map`}>
          <MapPin className="size-4" />
        </a>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Units List">
        <p className="mt-0.5 text-[12px] text-muted">
          {stats ? (
            <>
              <b className="text-green-700">{stats.connected.toLocaleString("en-IN")}</b> connected ·{" "}
              <b className="text-red-600">{stats.disconnected.toLocaleString("en-IN")}</b> disconnected of {stats.units.toLocaleString("en-IN")} units
            </>
          ) : (
            "Loading fleet status…"
          )}
          <span
            className={clsx("ml-3 inline-flex items-center gap-1 align-middle", conn === "open" ? "text-green-700" : "text-amber-700")}
            title="Only the rows on this page are streamed, so the page stays fast with any fleet size"
          >
            <Radio className="size-3.5" />
            {conn === "open" ? `streaming ${ids.length} visible units` : "live updates paused"}
          </span>
        </p>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by Unit, Site, City, Logger ID…" className="w-full sm:w-[250px]" />
        <Segmented<Status>
          value={status}
          onChange={reset(setStatus)}
          options={[
            { value: "all", label: "All" },
            { value: "online", label: <><span className="size-1.5 rounded-full bg-green-500" />Online</> },
            { value: "offline", label: <><span className="size-1.5 rounded-full bg-red-500" />Offline</> },
          ]}
        />
        <MultiSelect single options={agencies?.items.map((a) => ({ value: a.id, label: a.name })) ?? []} value={agency} onChange={reset(setAgency)} placeholder="Filter by Agency…" width={170} />
        <MultiSelect single options={ZONE_OPTIONS} value={zone} onChange={reset(setZone)} placeholder="Filter by Zone…" width={140} />
        <MultiSelect single options={models?.map((m) => ({ value: m.id, label: m.name })) ?? []} value={model} onChange={reset(setModel)} placeholder="Filter by Model…" width={165} />
        <div className="ml-auto flex items-center gap-2">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>

      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(u) => u.id}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        minWidth={1240}
        footer={<TableFooter page={t.page} pageSize={t.pageSize} total={data?.total ?? 0} onPage={t.setPage} onPageSize={t.setPageSize} sizes={[20, 50, 100, 200]} />}
      />
    </div>
  );
}

// ------------------------------------------------------------------ live cells
// Each cell subscribes to its own unit in the store, so a report from one data
// logger re-renders a handful of <td>s, not the whole table.

const LiveDot = memo(function LiveDot({ id, fallback }: { id: string; fallback: UnitSummary }) {
  const s = useUnitLive(id, fallback)!;
  return <StatusDot online={s.online} faults={s.faults} />;
});

const LivePower = memo(function LivePower({ id, fallback, capacityW }: { id: string; fallback: UnitSummary; capacityW: number }) {
  const s = useUnitLive(id, fallback)!;
  const [pv, pu] = powerParts(s.online ? s.power : 0);
  const [cv, cu] = powerParts(capacityW);
  return (
    <span key={s.lastSeen} className="tnum flash -mx-1 whitespace-nowrap rounded px-1">
      {pv} {pu !== cu && <span className="text-brand-600">{pu}</span>} / {cv} <span className="text-brand-600">{cu}</span>
    </span>
  );
});

const LiveEnergy = memo(function LiveEnergy({ id, fallback }: { id: string; fallback: UnitSummary }) {
  const s = useUnitLive(id, fallback)!;
  return (
    <span className="tnum whitespace-nowrap">
      {s.todayEnergy.toFixed(2)} <span className="text-muted">kWh</span>
    </span>
  );
});

const LiveLastSeen = memo(function LiveLastSeen({ id, fallback }: { id: string; fallback: UnitSummary }) {
  const s = useUnitLive(id, fallback)!;
  return <span className={clsx("whitespace-nowrap", !s.online && "text-muted")}>{fmtDateTime(s.lastSeen)}</span>;
});
