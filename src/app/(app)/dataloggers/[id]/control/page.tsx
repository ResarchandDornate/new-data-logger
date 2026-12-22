"use client";

import { useState } from "react";
import clsx from "clsx";
import { Play, Power, RotateCcw, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBanner, Skeleton, inputClass } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { UnitState } from "@/components/devices/UnitState";
import { ApiError, apiPost, qs, useApi } from "@/lib/api";
import { useIsStaff } from "@/lib/auth";
import { fmtDateTime, fmtPower } from "@/lib/format";
import type { CommandStatus, InverterCommand, InverterUnit } from "@/lib/types";
import { useDevice, useDeviceId, useUnitPresence, useUnits } from "../data";

type Cmd = "start" | "shutdown" | "reset";
const CMD: Record<Cmd, { label: string; icon: typeof Play; tone: "primary" | "danger" | "secondary"; warn: string }> = {
  start: { label: "Start", icon: Play, tone: "primary", warn: "The inverter will begin exporting power to the grid." },
  shutdown: { label: "Shutdown", icon: Power, tone: "danger", warn: "The inverter will stop producing power until it is started again." },
  reset: { label: "Reset", icon: RotateCcw, tone: "secondary", warn: "The inverter will reboot. Production stops for a minute or two." },
};

const STATUS_TONE: Record<CommandStatus, "gray" | "blue" | "green" | "red"> = { pending: "gray", sent: "blue", success: "green", failed: "red", publish_failed: "red" };

/** POST errors from units/{n}/command/, in plain words. */
const CMD_ERRORS: Record<number, string> = {
  400: "The request was rejected (missing confirmation or invalid command).",
  403: "Only staff users can control inverters.",
  404: "This inverter is not known to the backend.",
  409: "The logger slot for this inverter isn't known yet. Wait for the logger to report, then try again.",
  502: "The MQTT broker refused the command.",
  503: "Inverter commands are currently disabled on the server.",
};

export default function ControlTab() {
  const id = useDeviceId();
  const staff = useIsStaff();
  const { data: device } = useDevice(id);
  const { data: units, error } = useUnits(id);
  const presence = useUnitPresence(id);
  const [confirm, setConfirm] = useState<{ unit: InverterUnit; cmd: Cmd } | null>(null);
  const [unitFilter, setUnitFilter] = useState<number | null>(null);

  // poll fast while a command is in flight, slow otherwise
  const { data: cmds, mutate: refreshCmds } = useApi<{ results: InverterCommand[] }>(`/devices/devices/${id}/commands/${qs({ unit_id: unitFilter, limit: 50 })}`, {
    refreshInterval: (d) => (d?.results.some((c) => c.status === "pending" || c.status === "sent") ? 2000 : 30_000),
  });

  if (!staff)
    return (
      <Card>
        <EmptyState title="Staff only" hint="Inverter commands operate real plant equipment and are limited to staff accounts." icon={<ShieldAlert className="size-5" />} />
      </Card>
    );

  const columns: Column<InverterCommand>[] = [
    { key: "created", header: "Requested", className: "whitespace-nowrap", render: (c) => fmtDateTime(c.created_at) },
    { key: "unit", header: "Inverter", render: (c) => units?.units.find((u) => u.unit_id === c.unit_id)?.name ?? `#${c.unit_id}` },
    { key: "cmd", header: "Command", render: (c) => <span className="font-medium capitalize">{c.cmd}</span> },
    { key: "status", header: "Status", render: (c) => <Badge tone={STATUS_TONE[c.status] ?? "gray"}>{c.status.replace("_", " ")}</Badge> },
    { key: "by", header: "By", className: "text-muted", render: (c) => c.requested_by },
    { key: "responded", header: "Responded", className: "whitespace-nowrap", render: (c) => fmtDateTime(c.responded_at) },
    {
      key: "response",
      header: "Response",
      render: (c) => <code className="block max-w-[280px] truncate text-[11.5px] text-muted" title={JSON.stringify(c.response ?? c.publish_error)}>{c.publish_error ?? (c.response ? JSON.stringify(c.response) : "—")}</code>,
    },
    { key: "msgid", header: "Message ID", className: "text-[11.5px] text-faint", render: (c) => c.msgid },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-[15px] font-semibold">Setup and Control</h2>
      <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
        <span>
          These buttons operate real plant equipment at <b>{device?.name ?? "this site"}</b>. Every command asks for confirmation and is recorded with your name.
        </span>
      </div>
      {error && <ErrorBanner error={error} />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {!units &&
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-3 rounded-lg border border-line bg-surface p-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        {units?.units.map((u) => {
          const last = cmds?.results.find((c) => c.unit_id === u.unit_id);
          return (
            <div key={u.unit_id} className="flex flex-col rounded-lg border border-line bg-surface p-4 shadow-card">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">{u.name}</span>
                <span className="text-[11.5px] text-faint">#{u.unit_id}</span>
                <span className="ml-auto">
                  <UnitState state={presence.get(u.unit_id)?.state ?? u.state} reason={presence.get(u.unit_id)?.reason ?? u.state_reason} />
                </span>
              </div>
              <div className="mt-1 text-[12px] text-muted">
                {fmtPower(u.latest?.power)} now · {u.latest?.grid_connected ? "grid connected" : "not on grid"}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {(Object.keys(CMD) as Cmd[]).map((c) => {
                  const Icon = CMD[c].icon;
                  return (
                    <Button key={c} variant={CMD[c].tone} size="sm" onClick={() => setConfirm({ unit: u, cmd: c })}>
                      <Icon className="size-3.5" /> {CMD[c].label}
                    </Button>
                  );
                })}
              </div>
              <div className={clsx("mt-3 truncate text-[11.5px]", last ? "text-muted" : "text-faint")}>
                {last ? (
                  <>
                    Last: <span className="capitalize">{last.cmd}</span> · <span className={last.status === "failed" || last.status === "publish_failed" ? "text-red-600" : last.status === "success" ? "text-green-700" : "text-brand-600"}>{last.status.replace("_", " ")}</span> · {fmtDateTime(last.created_at)}
                  </>
                ) : (
                  "No commands sent yet"
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Card>
        <CardHeader
          title="Command History"
          actions={
            <select value={unitFilter ?? ""} onChange={(e) => setUnitFilter(e.target.value ? Number(e.target.value) : null)} className={clsx(inputClass, "w-44")} aria-label="Filter by inverter">
              <option value="">All inverters</option>
              {units?.units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.name}
                </option>
              ))}
            </select>
          }
        />
        <div className="px-3 pb-3">
          <DataTable columns={columns} rows={cmds?.results} rowKey={(c) => String(c.id)} loading={!cmds} minWidth={1040} empty={<EmptyState title="No commands yet" />} />
        </div>
      </Card>

      {confirm && (
        <ConfirmCommand
          deviceId={id}
          unit={confirm.unit}
          cmd={confirm.cmd}
          onClose={() => setConfirm(null)}
          onSent={() => {
            setConfirm(null);
            refreshCmds();
          }}
        />
      )}
    </div>
  );
}

function ConfirmCommand({ deviceId, unit, cmd, onClose, onSent }: { deviceId: number; unit: InverterUnit; cmd: Cmd; onClose: () => void; onSent: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const needsTyping = cmd === "shutdown";
  const word = unit.name;

  async function send() {
    setBusy(true);
    try {
      await apiPost(`/devices/devices/${deviceId}/units/${unit.unit_id}/command/`, { cmd, confirm: true });
      toast("success", `${CMD[cmd].label} sent`, `${unit.name}: waiting for the inverter to respond`);
      onSent();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      toast("error", `${CMD[cmd].label} not sent`, CMD_ERRORS[status] ?? (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${CMD[cmd].label} ${unit.name}?`}
      width={440}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={cmd === "shutdown" ? "danger" : "primary"} loading={busy} disabled={needsTyping && typed !== word} onClick={send}>
            {CMD[cmd].label}
          </Button>
        </>
      }
    >
      <p className="text-[13px] leading-relaxed text-muted">{CMD[cmd].warn}</p>
      {needsTyping && (
        <label className="mt-4 block">
          <span className="mb-1 block text-[12px] font-medium">
            Type <b className="text-ink">{word}</b> to confirm
          </span>
          <input className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
        </label>
      )}
    </Modal>
  );
}
