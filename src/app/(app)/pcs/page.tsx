"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { BatteryCharging, Lock } from "lucide-react";
import { Badge, EmptyState, ErrorBanner, PageHeader, SearchInput, Segmented } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { Flow, PcsConnPill, PcsStateBadge } from "@/components/pcs/bits";
import { devicePath, pcsUnitsPath, useFleetDevices, useFleetUnitDetails, usePcsFleet } from "@/components/pcs/data";
import { useNow } from "@/lib/realtime/hooks";
import { STATUS } from "@/lib/status";
import { DASH, fmtAgo, fmtDateTime, num } from "@/lib/format";
import { loggerStatusOf, pcsConnection, pcsLabel, v, withLoggerStatus, type PcsConn } from "@/lib/pcs";
import type { PcsFleetRow } from "@/lib/types";

type Filter = "all" | "live" | "stale" | "offline" | "fault";
type Row = PcsFleetRow & { conn: PcsConn; error: string | null; faults: number | null };

/**
 * Fleet of battery PCS units, read-only. One row per unit, not per logger: a logger can front
 * more than one PCS and each charges or discharges on its own. Status here follows the same
 * rule as the PCS tab: freshness from SERVER arrival, a Last Will newer than the last data is
 * offline at once, and inverter unit counts are ignored.
 */
export default function PcsFleetPage() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [hidden, toggleCol] = useHiddenColumns("pcs-fleet", ["fw", "temp"]);
  const now = useNow(15_000);
  const { data, error, isLoading, mutate } = usePcsFleet();

  const loggerIds = useMemo(() => [...new Set((data?.results ?? []).map((r) => r.device_id))].sort((a, b) => a - b), [data]);
  const { data: devices } = useFleetDevices(loggerIds);

  const base = useMemo(
    // withLoggerStatus: pcs_link / uplink / fw of a pcs_id >= 2 row live on the logger's pcs 1 row
    () => withLoggerStatus(data?.results ?? []).map((r) => ({ r, conn: pcsConnection(r, r.pcs_link, devices?.get(devicePath(r.device_id)), now || Date.now()) })),
    [data, devices, now],
  );
  // pcs_error is not in the fleet row on current backends: fetch the unit detail only for the
  // loggers where it matters (not live, or PCS link not ONLINE), unless the row already has it.
  const needError = useMemo(
    () => [...new Set(base.filter(({ r, conn }) => !("pcs_error" in r) && (conn.status !== "live" || (r.pcs_link && r.pcs_link.toUpperCase() !== "ONLINE"))).map(({ r }) => r.device_id))].sort((a, b) => a - b),
    [base],
  );
  const { data: details } = useFleetUnitDetails(needError);

  const rows: Row[] = useMemo(
    () =>
      base.map(({ r, conn }) => {
        const units = details?.get(pcsUnitsPath(r.device_id))?.units ?? [];
        const status = loggerStatusOf(units, units.find((u) => u.pcs_id === r.pcs_id)).status;
        const error = r.pcs_error ?? (status?.pcs_error ? String(status.pcs_error) : null);
        return { ...r, conn, error, faults: num(r.faults_active) };
      }),
    [base, details],
  );

  const counts = useMemo(() => {
    const c = { live: 0, stale: 0, offline: 0, fault: 0 };
    for (const r of rows) {
      if (r.conn.status === "live") c.live++;
      else if (r.conn.status === "stale") c.stale++;
      else c.offline++;
      if (isFaulted(r)) c.fault++;
    }
    return c;
  }, [rows]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "fault" ? !isFaulted(r) : filter !== "all" && r.conn.status !== filter) return false;
      if (!needle) return true;
      return [r.device_name, r.device_serial, r.asn, r.name, r.site].some((f) => f && String(f).toLowerCase().includes(needle));
    });
  }, [rows, filter, q]);

  const columns: Column<Row>[] = [
    { key: "status", header: "Status", hideable: false, render: (r) => <PcsConnPill conn={r.conn} /> },
    {
      key: "name",
      header: "Datalogger / PCS",
      hideable: false,
      render: (r) => (
        <div className="min-w-0">
          <Link href={`/dataloggers/${r.device_id}/pcs?pcs=${r.pcs_id}`} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
            {r.device_name || r.device_serial || `Logger ${r.device_id}`}
          </Link>
          <div className="whitespace-nowrap text-[11.5px] text-muted">
            {pcsLabel(r)} · {r.device_serial}
            {r.asn ? ` · ${r.asn}` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "link",
      header: "PCS link",
      render: (r) => {
        const l = r.pcs_link ? r.pcs_link.toUpperCase() : null;
        return (
          <div className="max-w-[260px]">
            <span className={clsx("whitespace-nowrap text-[12px] font-medium", l == null ? "text-faint" : l === "ONLINE" ? "text-green-700" : "text-amber-700")}>{l ?? DASH}</span>
            {r.error && (
              <div className="truncate text-[11.5px] text-amber-700" title={`PCS error: ${r.error}`}>
                {r.error}
              </div>
            )}
          </div>
        );
      },
    },
    { key: "state", header: "PCS state", render: (r) => <PcsStateBadge ist={r.latest?.values?.IST} state={r.latest?.values?.STATE ?? r.pcs_state} /> },
    { key: "power", header: "Active power", render: (r) => <Flow value={r.latest?.values?.POW} /> },
    {
      key: "soc",
      header: <span title="The PCS has no SOC register; state of charge comes from the battery's BMS">SOC</span>,
      className: "tnum whitespace-nowrap",
      render: (r) => (r.latest?.values?.SOC != null ? v(r.latest.values.SOC, "%", 0) : <span className="text-faint" title="Not available from the PCS (comes from the BMS)">{DASH}</span>),
    },
    {
      key: "battery",
      header: "Battery V / I",
      render: (r) => (
        <span className="tnum whitespace-nowrap">
          {v(r.latest?.values?.VBAT, "V", 1)} <span className="text-faint">/</span> <Flow value={r.latest?.values?.IBAT} unit="A" digits={1} />
        </span>
      ),
    },
    {
      key: "faults",
      header: "Faults",
      render: (r) => (r.faults == null ? <span className="text-faint">{DASH}</span> : r.faults > 0 ? <Badge tone="red">{r.faults} active</Badge> : <span className="text-[12px] text-muted">None</span>),
    },
    { key: "temp", header: "IGBT", className: "tnum whitespace-nowrap", render: (r) => v(r.latest?.values?.TIGBT, "°C", 1) },
    { key: "uplink", header: "Uplink", className: "whitespace-nowrap text-[12px] text-muted", render: (r) => r.uplink || DASH },
    { key: "fw", header: "Firmware", className: "whitespace-nowrap text-[12px] text-muted", render: (r) => r.fw || DASH },
    {
      key: "heard",
      header: "Last reading",
      hideable: false,
      render: (r) => (
        // aged from SERVER arrival; the logger's own clock can run hours off
        <span className="whitespace-nowrap" title={r.last_reading_at ? `received ${fmtDateTime(r.last_received_at)} · logger clock ${fmtDateTime(r.last_reading_at)}` : undefined}>
          {r.last_received_at ? fmtAgo(r.last_received_at, now || Date.now()) : <span className="text-faint">never</span>}
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Battery PCS"
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-chip px-2 py-[1px] text-[11px] font-medium text-muted" title="This portal never sends commands to a PCS">
            <Lock className="size-3" /> Read-only monitoring
          </span>
        }
      >
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
          {data ? (
            <>
              {(["live", "stale", "offline"] as const).map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className={clsx("size-1.5 rounded-full", STATUS[s].dot)} />
                  <b className="text-ink">{counts[s]}</b> {s === "stale" ? "no PCS data" : STATUS[s].label.toLowerCase()}
                </span>
              ))}
              {counts.fault > 0 && (
                <span className="inline-flex items-center gap-1.5 text-red-600">
                  <b>{counts.fault}</b> faulted
                </span>
              )}
              <span>refreshing every 15 s</span>
            </>
          ) : (
            "Loading PCS units…"
          )}
        </p>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, serial, ASN or site…" className="w-full sm:w-[300px]" />
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: <>All {data && <Badge>{rows.length}</Badge>}</> },
            { value: "live", label: "Live" },
            { value: "stale", label: "No PCS data" },
            { value: "offline", label: "Offline" },
            { value: "fault", label: <>Faulted {counts.fault > 0 && <Badge tone="red">{counts.fault}</Badge>}</> },
          ]}
        />
        <div className="ml-auto">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>

      {error && (
        <div className="mb-3">
          <ErrorBanner error={error} onRetry={() => mutate()} />
        </div>
      )}
      <DataTable
        columns={columns}
        rows={visible}
        rowKey={(r) => `${r.device_id}-${r.pcs_id}`}
        loading={isLoading && !data}
        hidden={hidden}
        minWidth={1150}
        empty={
          rows.length ? (
            <EmptyState icon={<BatteryCharging className="size-5" />} title="No PCS unit matches this filter" />
          ) : (
            <EmptyState
              icon={<BatteryCharging className="size-5" />}
              title="No PCS logger has reported yet"
              hint="A PCS appears here once its datalogger publishes on ornate/<site>/<serial>/pcs/1/… (schema ornate-pcs-1)."
            />
          )
        }
      />
    </div>
  );
}

function isFaulted(r: Row) {
  return (r.faults != null && r.faults > 0) || num(r.latest?.values?.IST) === 2;
}
