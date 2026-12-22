"use client";

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { BellRing, CheckCheck, CircleCheck, RefreshCw } from "lucide-react";
import { Badge, Button, ErrorBanner, SearchInput, Segmented } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { DateRange } from "@/components/ui/DateRange";
import { toast } from "@/components/ui/Toaster";
import { ZONE_NAME } from "@/components/ui/colors";
import { apiPost, qs, useApi } from "@/lib/api";
import { useChannel } from "@/lib/realtime/hooks";
import { useTableState } from "@/lib/useTableState";
import { fmtDateTimeNumeric, fromDateInput, toDateInput } from "@/lib/format";
import type { Alert, Paged } from "@/lib/types";

const SEVERITY_TONE = { critical: "red", warning: "amber", info: "green" } as const;
type ReadFilter = "all" | "unread" | "read";

export function AlertsView({ unitId, defaultDays = 1 }: { unitId?: string; defaultDays?: number }) {
  const t = useTableState({ key: "ts", dir: "desc" });
  const [types, setTypes] = useState<string[]>([]);
  const [read, setRead] = useState<ReadFilter>("all");
  const [from, setFrom] = useState(toDateInput(Date.now() - defaultDays * 86_400_000));
  const [to, setTo] = useState(toDateInput(Date.now()));
  const [fresh, setFresh] = useState(0);
  const [hidden, toggleCol] = useHiddenColumns("alerts");

  const { data: typeList } = useApi<{ type: string; severity: string }[]>("/api/alerts/types");
  const { data, error, isLoading, mutate } = useApi<Paged<Alert>>(
    `/api/alerts${qs({
      ...t.query,
      types,
      unit: unitId,
      read: read === "all" ? null : read === "read",
      from: fromDateInput(from),
      to: fromDateInput(to, true),
    })}`,
  );

  // High-volume fleets raise alerts constantly. Instead of reshuffling the table
  // under the user's cursor, count matching arrivals and offer a refresh.
  useChannel<Alert[]>("alerts", (incoming) => {
    const n = incoming.filter((a) => (!unitId || a.unitId === unitId) && (!types.length || types.includes(a.type))).length;
    if (n) setFresh((f) => f + n);
  });

  const refresh = () => {
    setFresh(0);
    t.setPage(1);
    setTo(toDateInput(Date.now()));
    mutate();
  };

  async function markRead(ids?: string[]) {
    try {
      const r = await apiPost<{ updated: number }>("/api/alerts/read", ids ? { ids } : { all: true });
      toast("success", ids ? "Marked as read" : `${r.updated} alerts marked as read`);
      mutate();
    } catch (e) {
      toast("error", "Could not update alerts", (e as Error).message);
    }
  }

  const columns: Column<Alert>[] = [
    {
      key: "ts",
      header: "Event Time",
      sortKey: "ts",
      hideable: false,
      render: (a) => (
        <span className={clsx("flex items-center gap-2 whitespace-nowrap", !a.read && "font-semibold")}>
          {!a.read && <span className="size-1.5 rounded-full bg-brand-500" aria-label="Unread" />}
          {fmtDateTimeNumeric(a.ts)}
        </span>
      ),
    },
    { key: "type", header: "Event", sortKey: "type", render: (a) => a.type },
    { key: "severity", header: "Severity", sortKey: "severity", render: (a) => <Badge tone={SEVERITY_TONE[a.severity]}>{a.severity[0].toUpperCase() + a.severity.slice(1)}</Badge> },
    ...(!unitId
      ? [
          {
            key: "unit",
            header: "Unit",
            sortKey: "unitId",
            render: (a: Alert) => (
              <Link href={`/units/${a.unitId}`} className="font-medium text-brand-600 hover:underline">
                {a.unitId}
              </Link>
            ),
          },
        ]
      : []),
    { key: "site", header: "Site", render: (a) => a.siteName },
    { key: "agency", header: "Agency", render: (a) => a.agencyName },
    { key: "zone", header: "Zone", render: (a) => ZONE_NAME[a.zone] },
    { key: "message", header: "Description", render: (a) => <span className="text-muted">{a.message}</span> },
    {
      key: "actions",
      header: "",
      hideable: false,
      width: 44,
      render: (a) =>
        !a.read && (
          <button type="button" onClick={() => markRead([a.id])} className="rounded p-1 text-muted hover:bg-canvas hover:text-green-700" aria-label="Mark as read" title="Mark as read">
            <CircleCheck className="size-4" />
          </button>
        ),
    },
  ];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <MultiSelect options={(typeList ?? []).map((x) => ({ value: x.type, label: x.type }))} value={types} onChange={(v) => { setTypes(v); t.setPage(1); }} placeholder="Search and Filter by Event Type…" width={230} />
        {!unitId && <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search and Filter by Unit, Site…" className="w-full sm:w-[230px]" />}
        <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); t.setPage(1); }} />
        <Button
          variant="soft"
          onClick={() => {
            setTypes([]);
            setRead("all");
            t.setSearch("");
            setFrom(toDateInput(Date.now() - defaultDays * 86_400_000));
            setTo(toDateInput(Date.now()));
          }}
        >
          Clear
        </Button>
        <Segmented<ReadFilter>
          value={read}
          onChange={(v) => { setRead(v); t.setPage(1); }}
          options={[
            { value: "all", label: "All" },
            { value: "unread", label: "Unread" },
            { value: "read", label: "Read" },
          ]}
        />
        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary" onClick={() => markRead()}>
            <CheckCheck className="size-3.5" /> Mark all read
          </Button>
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>

      {fresh > 0 && (
        <button
          type="button"
          onClick={refresh}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-md border border-brand-200 bg-brand-50 py-2 text-[12.5px] font-medium text-brand-700 hover:bg-brand-100"
        >
          <BellRing className="size-3.5" /> {fresh} new alert{fresh === 1 ? "" : "s"} · click to refresh <RefreshCw className="size-3.5" />
        </button>
      )}

      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(a) => a.id}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        minWidth={1100}
        footer={data && data.total > 0 ? <TableFooter page={t.page} pageSize={t.pageSize} total={data.total} onPage={t.setPage} onPageSize={t.setPageSize} /> : undefined}
      />
    </div>
  );
}
