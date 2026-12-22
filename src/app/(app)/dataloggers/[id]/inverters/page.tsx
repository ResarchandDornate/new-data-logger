"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { Badge, Button, ErrorBanner, inputClass } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FormField, Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { UnitState } from "@/components/devices/UnitState";
import { ApiError, apiPatch } from "@/lib/api";
import { DASH, fmtDateTime, fmtNum, fmtPower } from "@/lib/format";
import type { InverterUnit } from "@/lib/types";
import { countUnitsOnline } from "@/lib/unitPresence";
import { graceMinutes } from "@/lib/status";
import { useDeviceId, useUnitPresence, useUnits } from "../data";

export default function InvertersTab() {
  const id = useDeviceId();
  const { data, error, isLoading, mutate } = useUnits(id);
  const presence = useUnitPresence(id);
  const [renaming, setRenaming] = useState<InverterUnit | null>(null);
  const online = data ? countUnitsOnline(data.units, presence) : 0;
  const grace = graceMinutes(data?.online_grace_minutes);

  const columns: Column<InverterUnit>[] = [
    {
      key: "state",
      header: "State",
      render: (u) => {
        const p = presence.get(u.unit_id);
        return (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <UnitState state={p?.state ?? u.state} reason={p?.reason ?? u.state_reason} />
            {/* still Online but at 0 W: show how long, it turns Offline after the grace window */}
            {p?.state === "online" && p.zeroSince != null && <span className="text-[11px] text-muted">{p.reason.replace(/ \(.*\)$/, "")}</span>}
          </span>
        );
      },
    },
    {
      key: "name",
      header: "Inverter",
      render: (u) => (
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <Link href={`/dataloggers/${id}/inverters/${u.unit_id}`} className="font-medium text-brand-600 hover:underline">
            {u.name}
          </Link>
          <button type="button" onClick={() => setRenaming(u)} className="rounded p-1 text-faint hover:bg-canvas hover:text-ink" aria-label={`Rename ${u.name}`}>
            <Pencil className="size-3" />
          </button>
        </span>
      ),
    },
    { key: "unit", header: "Unit / Slot", className: "tnum whitespace-nowrap text-muted", render: (u) => `#${u.unit_id}${u.logger_slot != null ? ` · slot ${u.logger_slot}` : ""}` },
    { key: "serial", header: "Serial", className: "whitespace-nowrap", render: (u) => u.serial_number ?? DASH },
    { key: "rated", header: "Rated", className: "tnum whitespace-nowrap", render: (u) => fmtNum(u.rated_kw, 1, "kW") },
    { key: "power", header: "Power", render: (u) => <PowerBar w={u.latest?.power ?? null} ratedKw={u.rated_kw} /> },
    { key: "today", header: "Today", className: "tnum whitespace-nowrap", render: (u) => fmtNum(u.latest?.today_energy_kwh, 2, "kWh") },
    { key: "total", header: "Lifetime", className: "tnum whitespace-nowrap", render: (u) => fmtNum(u.latest?.total_energy_kwh, 1, "kWh") },
    { key: "eff", header: "Efficiency", className: "tnum whitespace-nowrap", render: (u) => fmtNum(u.latest?.efficiency, 2, "%") },
    { key: "temp", header: "Temp.", className: "tnum whitespace-nowrap", render: (u) => fmtNum(u.latest?.internal_temperature, 1, "°C") },
    { key: "freq", header: "Grid", className: "tnum whitespace-nowrap", render: (u) => (u.latest?.grid_connected ? fmtNum(u.latest.grid_frequency, 2, "Hz") : <span className="text-muted">not connected</span>) },
    {
      key: "faults",
      header: "Faults / Alarms",
      render: (u) => {
        const f = u.latest?.active_faults ?? [];
        const a = u.latest?.active_alarms ?? [];
        if (!f.length && !a.length) return <span className="text-faint">{DASH}</span>;
        return (
          <span className="flex flex-wrap gap-1">
            {f.map((x, i) => <Badge key={`f${i}`} tone="red">{x}</Badge>)}
            {a.map((x, i) => <Badge key={`a${i}`} tone="amber">{x}</Badge>)}
          </span>
        );
      },
    },
    { key: "ts", header: "Last Reading", className: "whitespace-nowrap", render: (u) => fmtDateTime(u.latest?.timestamp) },
  ];

  return (
    <div>
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="text-[15px] font-semibold">Inverters</h2>
        {data && (
          <span className="text-[12px] text-muted">
            {online} of {data.unit_count} online · offline after {grace} min at 0 W
          </span>
        )}
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable columns={columns} rows={data?.units} rowKey={(u) => String(u.unit_id)} loading={isLoading} minWidth={1320} />

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename inverter" width={420}>
        {renaming && (
          <RenameForm
            key={renaming.unit_id}
            deviceId={id}
            unit={renaming}
            onDone={() => {
              setRenaming(null);
              mutate();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function PowerBar({ w, ratedKw }: { w: number | null; ratedKw: number | null }) {
  const pct = w != null && ratedKw ? Math.min(100, (w / (ratedKw * 1000)) * 100) : null;
  return (
    <span className="flex min-w-[120px] items-center gap-2">
      <span className="tnum w-[68px] whitespace-nowrap">{fmtPower(w)}</span>
      {pct != null && (
        <span className="h-1.5 w-12 overflow-hidden rounded-full bg-chip" title={`${pct.toFixed(0)}% of rated`}>
          <span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
        </span>
      )}
    </span>
  );
}

function RenameForm({ deviceId, unit, onDone }: { deviceId: number; unit: InverterUnit; onDone: () => void }) {
  const [name, setName] = useState(unit.name);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (name.length > 80) return setErr("80 characters at most");
    setBusy(true);
    try {
      await apiPatch(`/devices/devices/${deviceId}/units/${unit.unit_id}/rename/`, { name: name.trim() });
      toast("success", "Inverter renamed", name.trim() || `Inverter ${unit.unit_id}`);
      onDone();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.fields.name ?? e.message) : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <FormField label="Name" error={err ?? undefined}>
        <input className={inputClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} autoFocus />
      </FormField>
      <p className="text-[12px] text-muted">Leave empty to reset to &ldquo;Inverter {unit.unit_id}&rdquo;.</p>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={save} loading={busy}>
          Save
        </Button>
      </div>
    </div>
  );
}
