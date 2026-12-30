"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { MapPin, Plus, Radio, Wifi, WifiOff } from "lucide-react";
import { Badge, Button, ErrorBanner, PageHeader, SearchInput, StatusDot } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { Modal } from "@/components/ui/Modal";
import { DeviceForm } from "@/components/devices/DeviceForm";
import { qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { useDeviceStatus, useNow, usePollMs, useSocketState } from "@/lib/realtime/hooks";
import { useLive } from "@/lib/realtime/store";
import { STATUS, STATUS_ORDER } from "@/lib/status";
import { DASH, fmtAgo, fmtDateTime, fmtNum, num, powerParts } from "@/lib/format";
import type { Device, FleetSummary, FleetSummaryRow, Manufacturer, Overview, Paged } from "@/lib/types";

const PAGE_SIZE = 100; // fixed by the backend for devices/

export default function DataloggersPage() {
  const router = useRouter();
  const t = useTableState({ key: "name", dir: "asc" }, PAGE_SIZE);
  const [mf, setMf] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [hidden, toggleCol] = useHiddenColumns("dataloggers", ["serial", "firmware", "installed"]);
  const poll = usePollMs();
  const conn = useSocketState();
  const liveUpdates = useLive((s) => s.updates);

  const { data: mfs } = useApi<Paged<Manufacturer>>("/devices/manufacturers/?page_size=100");
  const { data: ov } = useApi<Overview>("/devices/devices/overview/", { refreshInterval: poll });
  const { data, error, isLoading, mutate } = useApi<Paged<Device>>(`/devices/devices/${qs({ page: t.page, search: t.q, ordering: t.ordering, manufacturer: mf[0] })}`, { refreshInterval: 5 * 60_000 });
  // keyed by device id; power/energy are summed across inverters, temperature averaged
  const { data: fleet } = useApi<FleetSummary>("/devices/devices/fleet-summary/", { refreshInterval: poll });

  const columns: Column<Device>[] = [
    { key: "status", header: "", hideable: false, width: 34, render: (d) => <LiveDot device={d} faulted={fleet?.[d.id]?.units_faulted} /> },
    {
      key: "name",
      header: "Datalogger",
      sortKey: "name",
      hideable: false,
      render: (d) => (
        <Link href={`/dataloggers/${d.id}`} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
          {d.name}
        </Link>
      ),
    },
    { key: "serial", header: "Serial", className: "whitespace-nowrap", render: (d) => <span className="text-ink/80">{d.serial_number}</span> },
    { key: "location", header: "Location", className: "whitespace-nowrap", render: (d) => [d.city, d.state].filter(Boolean).join(", ") || <span className="text-faint">{DASH}</span> },
    {
      key: "inverters",
      header: "Inverters",
      // PCS loggers: inverter unit counts (units_configured / units_answering) do not apply
      render: (d) =>
        d.pcs_units ? (
          <Link href={`/dataloggers/${d.id}/pcs`} className="hover:underline">
            <Badge tone="purple">Battery PCS{d.pcs_units > 1 ? ` ×${d.pcs_units}` : ""}</Badge>
          </Link>
        ) : (
          <Inverters row={fleet?.[d.id]} configured={d.units_configured} />
        ),
    },
    { key: "power", header: "Power / Capacity", render: (d) => <PowerCell row={fleet?.[d.id]} capacityKw={num(d.capacity)} /> },
    { key: "today", header: "Today", className: "whitespace-nowrap tnum", render: (d) => fmtNum(fleet?.[d.id]?.today_energy_kwh, 2, "kWh") },
    { key: "temp", header: "Temp.", className: "whitespace-nowrap tnum", render: (d) => fmtNum(fleet?.[d.id]?.temperature, 1, "°C") },
    { key: "link", header: "Link", render: (d) => <LinkCell device={d} /> },
    { key: "firmware", header: "Firmware", className: "whitespace-nowrap text-[12px] text-muted", render: (d) => d.firmware_reported ?? DASH },
    { key: "heard", header: "Last Heard", hideable: false, render: (d) => <LastHeard device={d} /> },
    { key: "installed", header: "Installed", sortKey: "installation_date", className: "whitespace-nowrap", render: (d) => d.installation_date ?? DASH },
    {
      key: "map",
      header: "",
      hideable: false,
      width: 40,
      render: (d) =>
        num(d.latitude) != null && num(d.longitude) != null ? (
          <a href={`https://www.google.com/maps?q=${d.latitude},${d.longitude}`} target="_blank" rel="noreferrer" className="text-green-600 hover:text-green-700" aria-label={`Show ${d.name} on a map`}>
            <MapPin className="size-4" />
          </a>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dataloggers"
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" /> New Datalogger
          </Button>
        }
      >
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
          {ov
            ? STATUS_ORDER.filter((s) => ov.status_breakdown[s]).map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5" title={STATUS[s].hint}>
                  <span className={clsx("size-1.5 rounded-full", STATUS[s].dot)} />
                  <b className="text-ink">{(ov.status_breakdown[s] ?? 0).toLocaleString("en-IN")}</b> {STATUS[s].label.toLowerCase()}
                </span>
              ))
            : "Loading fleet status…"}
          <span className={clsx("inline-flex items-center gap-1", conn === "open" ? "text-green-700" : "text-muted")}>
            <Radio className="size-3.5" />
            {conn === "open" ? `live · ${liveUpdates.toLocaleString("en-IN")} updates received` : "refreshing every 30 s"}
          </span>
        </p>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by name, serial or city…" className="w-full sm:w-[300px]" />
        <MultiSelect
          single
          options={mfs?.results.map((m) => ({ value: String(m.id), label: m.company_name })) ?? []}
          value={mf}
          onChange={(v) => {
            setMf(v);
            t.setPage(1);
          }}
          placeholder="Filter by Manufacturer…"
          width={220}
        />
        <div className="ml-auto">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>

      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(d) => String(d.id)}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        minWidth={1100}
        footer={<TableFooter page={t.page} pageSize={PAGE_SIZE} total={data?.count ?? 0} onPage={t.setPage} />}
      />

      <Modal open={adding} onClose={() => setAdding(false)} title="New Datalogger" width={640}>
        <DeviceForm
          onCancel={() => setAdding(false)}
          onSaved={(d) => {
            setAdding(false);
            mutate();
            router.push(`/dataloggers/${d.id}`);
          }}
        />
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ cells
const LiveDot = memo(function LiveDot({ device, faulted }: { device: Device; faulted?: number }) {
  const { status } = useDeviceStatus(device);
  return <StatusDot status={status} faults={faulted} />;
});

function Inverters({ row, configured }: { row?: FleetSummaryRow; configured: number | null }) {
  if (!row) return <span className="text-faint">{configured != null ? `– / ${configured}` : DASH}</span>;
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="tnum">
        <b className={row.units_online < row.unit_count ? "text-amber-700" : "text-ink"}>{row.units_online}</b> / {row.unit_count}
      </span>
      {row.units_faulted > 0 && <Badge tone="red">{row.units_faulted} fault</Badge>}
    </span>
  );
}

function PowerCell({ row, capacityKw }: { row?: FleetSummaryRow; capacityKw: number | null }) {
  const [pv, pu] = powerParts(row?.power);
  const [cv, cu] = powerParts(capacityKw ? capacityKw * 1000 : null);
  return (
    <span className="tnum whitespace-nowrap">
      {pv} {pu && pu !== cu && <span className="text-brand-600">{pu}</span>}
      {capacityKw ? (
        <>
          {" "}
          / {cv} <span className="text-brand-600">{cu}</span>
        </>
      ) : (
        pu === cu && pu && <span className="text-brand-600">{pu}</span>
      )}
    </span>
  );
}

function LinkCell({ device }: { device: Device }) {
  const up = device.link_state === "online";
  return (
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap text-[12px]", up ? "text-ink/80" : "text-muted")} title={`MQTT link ${device.link_state} since ${fmtDateTime(device.link_state_since)}`}>
      {up ? <Wifi className="size-3.5 text-green-600" /> : <WifiOff className="size-3.5 text-red-500" />}
      {device.link_path ?? DASH}
    </span>
  );
}

const LastHeard = memo(function LastHeard({ device }: { device: Device }) {
  const { heardAt } = useDeviceStatus(device);
  const now = useNow(10_000);
  return (
    <span className="whitespace-nowrap" title={fmtDateTime(heardAt)}>
      {heardAt ? fmtAgo(heardAt, now || Date.now()) : <span className="text-faint">never</span>}
    </span>
  );
});
