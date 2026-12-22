"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MapPin } from "lucide-react";
import { Badge, ErrorBanner, PageHeader, SearchInput } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { ZONE_NAME, ZONE_TONE } from "@/components/ui/colors";
import { qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { fmtDate, fmtPower } from "@/lib/format";
import type { Paged, Site } from "@/lib/types";

const ZONE_OPTIONS = Object.entries(ZONE_NAME).map(([value, label]) => ({ value, label }));

export default function SitesPage() {
  return (
    <Suspense>
      <Sites />
    </Suspense>
  );
}

function Sites() {
  const params = useSearchParams();
  const t = useTableState({ key: "createdAt", dir: "desc" }, 20, params.get("q") ?? "");
  const [zone, setZone] = useState<string[]>(params.get("zone") ? [params.get("zone")!] : []);
  const [hidden, toggleCol] = useHiddenColumns("sites");
  const { data, error, isLoading, mutate } = useApi<Paged<Site>>(`/api/sites${qs({ ...t.query, zone: zone[0] })}`);

  const columns: Column<Site>[] = [
    { key: "name", header: "Site", sortKey: "name", hideable: false, render: (s) => <span className="font-medium">{s.name}</span> },
    { key: "id", header: "Site ID", render: (s) => <span className="text-muted">{s.id}</span> },
    { key: "city", header: "City", sortKey: "city", render: (s) => `${s.city}, ${s.state}` },
    { key: "zone", header: "Zone", render: (s) => <Badge tone={ZONE_TONE[s.zone]}>{ZONE_NAME[s.zone]}</Badge> },
    { key: "agency", header: "Agency", sortKey: "agency", render: (s) => s.agencyName },
    {
      key: "units",
      header: "Units",
      sortKey: "units",
      render: (s) => (
        <span className="flex flex-wrap gap-1">
          {s.unitIds.map((u) => (
            <Link key={u} href={`/units/${u}`} className="font-medium text-brand-600 hover:underline">
              {u}
            </Link>
          ))}
        </span>
      ),
    },
    { key: "capacity", header: "Capacity", sortKey: "capacity", render: (s) => <span className="tnum">{fmtPower(s.capacityW)}</span> },
    { key: "createdAt", header: "Created At", sortKey: "createdAt", render: (s) => <span className="whitespace-nowrap">{fmtDate(s.createdAt)}</span> },
    {
      key: "map",
      header: "",
      hideable: false,
      width: 48,
      render: (s) => (
        <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="text-green-600 hover:text-green-700" aria-label="Open in maps">
          <MapPin className="size-4" />
        </a>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Sites List" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by Site, City, Agency…" className="w-full sm:w-[300px]" />
        <MultiSelect single options={ZONE_OPTIONS} value={zone} onChange={(v) => { setZone(v); t.setPage(1); }} placeholder="Filter by Zone…" width={180} />
        <div className="ml-auto">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(s) => s.id}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        minWidth={1080}
        footer={<TableFooter page={t.page} pageSize={t.pageSize} total={data?.total ?? 0} onPage={t.setPage} onPageSize={t.setPageSize} />}
      />
    </div>
  );
}
