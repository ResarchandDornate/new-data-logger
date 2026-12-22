"use client";

import { useState } from "react";
import { Button, ErrorBanner, PageHeader, SearchInput } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { DateRange } from "@/components/ui/DateRange";
import { qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { fmtDateTimeNumeric, fromDateInput, toDateInput } from "@/lib/format";
import type { AuditLog, Paged } from "@/lib/types";

const DAY = 86_400_000;

export default function AuditLogsPage() {
  const t = useTableState({ key: "ts", dir: "desc" });
  const [events, setEvents] = useState<string[]>([]);
  const [from, setFrom] = useState(toDateInput(Date.now() - DAY));
  const [to, setTo] = useState(toDateInput(Date.now()));
  const [hidden, toggleCol] = useHiddenColumns("audit");

  const { data: eventList } = useApi<string[]>("/api/audit-logs/events");
  const { data, error, isLoading, mutate } = useApi<Paged<AuditLog>>(
    `/api/audit-logs${qs({ ...t.query, events, from: fromDateInput(from), to: fromDateInput(to, true) })}`,
    { refreshInterval: 30_000 },
  );

  const columns: Column<AuditLog>[] = [
    { key: "ts", header: "Event Time", sortKey: "ts", hideable: false, render: (l) => <span className="tnum whitespace-nowrap">{fmtDateTimeNumeric(l.ts)}</span> },
    { key: "event", header: "Event", sortKey: "event", render: (l) => l.event },
    { key: "user", header: "User", sortKey: "user", render: (l) => l.userName },
    { key: "description", header: "Event Description", render: (l) => <span className="text-ink/90">{l.description}</span> },
  ];

  return (
    <div>
      <PageHeader title="Audit Logs" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <MultiSelect options={(eventList ?? []).map((e) => ({ value: e, label: e }))} value={events} onChange={(v) => { setEvents(v); t.setPage(1); }} placeholder="Search and Filter by Event…" width={220} />
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by User or Description…" className="w-full sm:w-[240px]" />
        <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); t.setPage(1); }} />
        <Button
          variant="soft"
          onClick={() => {
            setEvents([]);
            t.setSearch("");
            setFrom(toDateInput(Date.now() - DAY));
            setTo(toDateInput(Date.now()));
          }}
        >
          Clear
        </Button>
        <div className="ml-auto">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(l) => l.id}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        minWidth={900}
        footer={<TableFooter page={t.page} pageSize={t.pageSize} total={data?.total ?? 0} onPage={t.setPage} onPageSize={t.setPageSize} />}
      />
    </div>
  );
}
