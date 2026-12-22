"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge, SearchInput } from "@/components/ui/primitives";
import { DataTable, TableFooter, type Column, type SortState } from "@/components/ui/DataTable";
import { DASH, fmtDateTimeNumeric, toMs } from "@/lib/format";
import type { FaultEvent } from "@/lib/types";

/** Client-side paged/sorted/searchable fault table (faults/ returns at most `limit` rows). */
export function FaultsTable({ rows, showDevice = true, loading, live }: { rows: FaultEvent[] | undefined; showDevice?: boolean; loading?: boolean; live?: boolean }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [sort, setSort] = useState<SortState>({ key: "timestamp", dir: "desc" });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let out = rows ?? [];
    if (s) out = out.filter((f) => [f.device_name, f.serial_number, f.fault, f.fault_hex].some((v) => String(v ?? "").toLowerCase().includes(s)));
    const dir = sort.dir === "asc" ? 1 : -1;
    const get = (f: FaultEvent) => (sort.key === "timestamp" ? (toMs(f.timestamp) ?? 0) : String(f[sort.key as keyof FaultEvent] ?? ""));
    return [...out].sort((a, b) => (get(a) > get(b) ? dir : get(a) < get(b) ? -dir : 0));
  }, [rows, q, sort]);

  const columns: Column<FaultEvent>[] = [
    {
      key: "timestamp",
      header: live ? "Since" : "Event Time",
      sortKey: "timestamp",
      render: (f) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          {live && <span className="size-1.5 rounded-full bg-red-500" />}
          {fmtDateTimeNumeric(f.timestamp)}
        </span>
      ),
    },
    ...(showDevice
      ? [
          {
            key: "device_name",
            header: "Datalogger",
            sortKey: "device_name",
            render: (f: FaultEvent) => (
              <Link href={`/dataloggers/${f.device_id}/alerts`} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
                {f.device_name}
              </Link>
            ),
          },
          { key: "serial", header: "Serial", className: "whitespace-nowrap text-muted", render: (f: FaultEvent) => f.serial_number },
        ]
      : []),
    { key: "unit", header: "Inverter", render: (f) => (f.unit_id ? `#${f.unit_id}` : DASH) },
    { key: "fault", header: "Fault", render: (f) => f.fault ?? <span className="text-muted">Hardware fault</span> },
    { key: "hex", header: "Code", render: (f) => <code className="text-[12px]">{f.fault_hex ?? DASH}</code> },
    { key: "hw", header: "Type", render: (f) => (f.hw_fault ? <Badge tone="red">Hardware</Badge> : <Badge>Status</Badge>) },
    ...(live ? [{ key: "status", header: "Status", render: (f: FaultEvent) => <Badge tone="red">{f.status ?? "active"}</Badge> }] : []),
  ];

  return (
    <div>
      <div className="mb-3">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder={showDevice ? "Search by datalogger, serial or fault…" : "Search faults…"}
          className="w-full sm:w-[300px]"
        />
      </div>
      <DataTable
        columns={columns}
        rows={filtered.slice((page - 1) * size, page * size)}
        rowKey={(f) => `${f.device_id}-${f.unit_id ?? 0}-${f.timestamp}-${f.fault_hex}`}
        loading={loading}
        sort={sort}
        onSort={(s) => {
          setSort(s);
          setPage(1);
        }}
        minWidth={showDevice ? 980 : 720}
        footer={
          filtered.length > 0 ? (
            <TableFooter
              page={page}
              pageSize={size}
              total={filtered.length}
              onPage={setPage}
              onPageSize={(n) => {
                setSize(n);
                setPage(1);
              }}
            />
          ) : undefined
        }
      />
    </div>
  );
}
