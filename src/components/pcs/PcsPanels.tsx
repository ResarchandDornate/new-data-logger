"use client";

import clsx from "clsx";
import { Activity, Info, Radio } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { DASH, fmtDateTime, fmtNum, num } from "@/lib/format";
import {
  decodeDerateFlag,
  decodeGridState,
  decodeMode,
  decodeOffGridMode,
  decodeOpStatus,
  decodePhaseSeq,
  decodeRunCmd,
  decodeStsGrid,
  decodeStsOn,
  decodeWiring,
  fmtDuration,
  onOff,
  v,
  yesNo,
} from "@/lib/pcs";
import type { PcsReading, PcsUnit, PcsValues } from "@/lib/types";
import { Flow, KvGrid, PcsStateBadge, PhaseTable } from "./bits";

// Live readout of one PCS, grouped the way the logger sends it: the four data parts
// AC / POWER / DC / STATUS each get a panel. A value the PCS did not report renders "—",
// never 0: a 0 V phase is a fault, a "—" phase is a part that has not arrived.

const raw = (x: unknown) => (x == null || x === "" ? DASH : String(x));
const PART_NAMES: Record<number, string> = { 1: "AC", 2: "power", 3: "DC", 4: "status" };
const Sub = ({ children }: { children: React.ReactNode }) => <span className="text-[12px] font-normal text-muted">{children}</span>;

function AcPanel({ x }: { x: PcsValues }) {
  return (
    <Card>
      <CardHeader title="AC" actions={<Sub>Grid side · part 1</Sub>} />
      <div className="px-4 pb-4">
        <KvGrid
          cols={3}
          rows={[
            { label: "Grid frequency", value: v(x.FRQ, "Hz", 2) },
            { label: "Phase sequence", value: decodePhaseSeq(x.PSEQ), title: "PSEQ" },
            { label: "Total power factor", value: v(x.PF, "", 3) },
          ]}
        />
      </div>
      <PhaseTable
        head={["V (L-N)", "V (L-L)", "Current", "Inductor", "PF"]}
        minWidth={480}
        rows={[
          ["R", "VRN", "VRY", "RY", "IR", "ILR", "PFR"],
          ["Y", "VYN", "VYB", "YB", "IY", "ILY", "PFY"],
          ["B", "VBN", "VBR", "BR", "IB", "ILB", "PFB"],
        ].map(([p, vn, vl, ll, i, il, pf]) => ({
          label: p,
          cells: [v(x[vn], "V", 1), <>{v(x[vl], "V", 1)} <span className="text-[11px] text-faint">{ll}</span></>, v(x[i], "A", 1), v(x[il], "A", 1), v(x[pf], "", 3)],
        }))}
      />
    </Card>
  );
}

function PowerPanel({ x }: { x: PcsValues }) {
  const derating = (num(x.DERATEFLAG) ?? 0) !== 0;
  return (
    <Card>
      <CardHeader title="Power" actions={<Sub>Part 2 · + discharge / − charge</Sub>} />
      <div className="px-4 pb-4">
        <KvGrid
          rows={[
            { label: "Active power", value: <Flow value={x.POW} />, title: "POW" },
            { label: "Reactive power", value: v(x.RPOW, "kvar"), title: "RPOW, + inductive" },
            { label: "Apparent power", value: v(x.APOW, "kVA") },
            { label: "Power factor", value: v(x.PF, "", 3) },
            { label: "P setpoint", value: <Flow value={x.PSET} />, title: "PSET, the setpoint held in the PCS" },
            { label: "Q setpoint", value: v(x.QSET, "kvar"), title: "QSET, + inductive / − capacitive" },
            { label: "Derating factor", value: v(x.DERATE, "", 3), title: "1 = no derating" },
            { label: "Derating cause", value: <span className={clsx(derating && "text-amber-700")}>{decodeDerateFlag(x.DERATEFLAG)}</span> },
          ]}
        />
      </div>
      <PhaseTable
        head={["Active", "Reactive", "Apparent"]}
        rows={[
          ["R", "POWR", "RPOWR", "APOWR"],
          ["Y", "POWY", "RPOWY", "APOWY"],
          ["B", "POWB", "RPOWB", "APOWB"],
        ].map(([p, a, r, s]) => ({ label: p, cells: [<Flow key="p" value={x[a]} />, v(x[r], "kvar"), v(x[s], "kVA")] }))}
      />
    </Card>
  );
}

function DcPanel({ x }: { x: PcsValues }) {
  const sts = decodeStsGrid(x.STSGRID);
  return (
    <Card>
      <CardHeader title="DC & temperatures" actions={<Sub>Battery side · part 3</Sub>} />
      <div className="px-4 pb-4">
        <KvGrid
          rows={[
            { label: "Battery voltage", value: v(x.VBAT, "V", 1) },
            { label: "Battery current", value: <Flow value={x.IBAT} unit="A" digits={1} />, title: "IBAT, + discharge / − charge" },
            { label: "DC power", value: <Flow value={x.DCKW} />, title: "DCKW, + discharge / − charge" },
            { label: "Total DC current", value: <Flow value={x.IDC} unit="A" digits={1} />, title: "IDC, parallel modules" },
            { label: "DC bus", value: v(x.VBUS, "V", 1) },
            { label: "Bus + / −", value: x.VBUSP == null && x.VBUSN == null ? DASH : `${v(x.VBUSP, "", 1)} / ${v(x.VBUSN, "V", 1)}` },
            { label: "IGBT temperature", value: v(x.TIGBT, "°C", 1) },
            { label: "Ambient temperature", value: v(x.TAMB, "°C", 1) },
            { label: "Inductor temperature", value: v(x.TIND, "°C", 1) },
            { label: "Insulation Rx / Ry", value: x.INSRX == null && x.INSRY == null ? DASH : `${v(x.INSRX, "", 0)} / ${v(x.INSRY, "kΩ", 0)}`, title: "A falling value points at moisture or damage" },
            { label: "STS", value: decodeStsOn(x.STSON), title: `STSON (0x0219) = ${raw(x.STSON)}` },
            { label: "STS grid status", value: <span className={clsx(sts.bad && "text-red-600")}>{sts.text}</span>, title: `STSGRID (0x021A) = ${raw(x.STSGRID)}` },
          ]}
        />
        {/* SOC / SOH are always null in this protocol: the PCS has no such registers. */}
        <p className="mt-3 text-[11.5px] text-faint">State of charge and health are not available from the PCS; they come from the battery&apos;s BMS.</p>
      </div>
    </Card>
  );
}

function StatusPanel({ x }: { x: PcsValues }) {
  const kwh = (k: string) => v(x[k], "kWh", 1);
  return (
    <Card>
      <CardHeader title="Status & energy" actions={<Sub>Part 4 · the PCS&apos;s own counters</Sub>} />
      <div className="px-4 pb-4">
        <KvGrid
          rows={[
            { label: "State", value: <PcsStateBadge ist={x.IST} state={x.STATE} />, title: `IST ${raw(x.IST)} · STATE ${raw(x.STATE)}` },
            { label: "Grid connection", value: decodeGridState(x.GRIDSTATE), title: `GRIDSTATE (0x605C) = ${raw(x.GRIDSTATE)}` },
            { label: "Operating status", value: decodeOpStatus(x.OPSTATUS), title: `OPSTATUS (0x6057) = ${raw(x.OPSTATUS)}` },
            { label: "Mode", value: decodeMode(x.MODE), title: `MODE (0x605B) = ${raw(x.MODE)}` },
            { label: "Run command", value: decodeRunCmd(x.RUNCMD), title: `RUNCMD (0x500B) = ${raw(x.RUNCMD)}` },
            { label: "Active faults", value: raw(x.FAULTS) },
          ]}
        />
      </div>
      <PhaseTable
        head={["Charge today", "Discharge today", "Charge lifetime", "Discharge lifetime"]}
        minWidth={520}
        rows={[
          { label: "AC", cells: [kwh("KWHACCHGD"), kwh("KWHACDISD"), kwh("KWHACCHG"), kwh("KWHACDIS")] },
          { label: "DC", cells: [kwh("KWHDCCHGD"), kwh("KWHDCDISD"), kwh("KWHDCCHG"), kwh("KWHDCDIS")] },
        ]}
      />
    </Card>
  );
}

/** The four data-part panels of one reading. */
export function PcsLivePanels({ reading }: { reading: PcsReading | null | undefined }) {
  if (!reading)
    return (
      <Card>
        <EmptyState
          icon={<Activity className="size-5" />}
          title="No PCS reading yet"
          hint="The logger publishes data only while the PCS answers it. If the logger is online but shows no PCS link, it cannot read the PCS."
        />
      </Card>
    );
  const x = reading.values ?? {};
  const missing = Array.isArray(reading.parts) ? [1, 2, 3, 4].filter((p) => !reading.parts.includes(p)) : [];
  return (
    <div className="space-y-3">
      {(reading.queued_offline || missing.length > 0 || reading.timestamp_is_estimated) && (
        <div className="flex flex-wrap items-center gap-2">
          {reading.queued_offline && <Badge tone="blue">Sent late from the logger&apos;s backlog</Badge>}
          {reading.timestamp_is_estimated && <Badge tone="amber">Logger clock not set: arrival time used</Badge>}
          {/* A reading merges four messages; one that never arrived leaves its panel as dashes. */}
          {missing.length > 0 && <Badge tone="amber">Missing part {missing.map((p) => `${p} (${PART_NAMES[p]})`).join(", ")}</Badge>}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AcPanel x={x} />
        <PowerPanel x={x} />
        <DcPanel x={x} />
        <StatusPanel x={x} />
      </div>
    </div>
  );
}

/**
 * Logger diagnostics from the retained status message (units[].status). The message is
 * logger-wide and stored on pcs 1 only: pass status / statusAt from loggerStatusOf() so
 * other units show it too.
 */
export function PcsStatusCard({ unit, status, statusAt }: { unit: PcsUnit | undefined; status?: PcsUnit["status"]; statusAt?: PcsUnit["status_updated_at"] }) {
  const s = status !== undefined ? status : unit?.status;
  const at = statusAt !== undefined ? statusAt : unit?.status_updated_at;
  if (!s)
    return (
      <Card>
        <CardHeader title="Logger & link diagnostics" />
        <EmptyState icon={<Radio className="size-5" />} title="No status message received yet" hint="The logger publishes its status every 60 s while connected." />
      </Card>
    );
  const link = s.pcs_link ? String(s.pcs_link).toUpperCase() : null;
  const ok = num(s.poll_ok);
  const fail = num(s.poll_fail);
  const total = ok != null && fail != null ? ok + fail : null;
  return (
    <Card>
      <CardHeader title="Logger & link diagnostics" actions={<Sub>status of {fmtDateTime(at)}</Sub>} />
      <div className="px-4 pb-4">
        {s.pcs_error && (
          <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
            <b>PCS error:</b> {String(s.pcs_error)}
          </div>
        )}
        <KvGrid
          cols={3}
          rows={[
            { label: "Logger", value: raw(s.state ?? unit?.logger_state) },
            { label: "PCS link", value: link ? <span className={link === "ONLINE" ? "text-green-700" : "text-amber-700"}>{link}</span> : DASH, title: "Whether the PCS answers the logger over Modbus" },
            { label: "PCS address", value: raw(s.pcs_peer) },
            { label: "PCS error", value: s.pcs_error ? <span className="text-amber-700">{String(s.pcs_error)}</span> : "None" },
            { label: "PCS state", value: <PcsStateBadge state={s.pcs_state} /> },
            { label: "Reading age (logger)", value: fmtDuration(s.pcs_age_s), title: "pcs_age_s: age of the logger's last PCS read" },
            { label: "Polls ok / failed", value: ok == null && fail == null ? DASH : `${raw(ok)} / ${raw(fail)}`, title: total && fail != null ? `${fmtNum((fail / total) * 100, 1)} % of Modbus polls failed` : undefined },
            { label: "Faults", value: raw(s.faults) },
            { label: "Uptime", value: fmtDuration(s.uptime_s) },
            { label: "Uplink", value: raw(s.uplink), title: "Commands and firmware updates need WiFi; GSM only sends" },
            { label: "PCS port", value: raw(s.source) },
            { label: "Firmware", value: raw(s.fw) },
            { label: "Buffered readings", value: raw(s.buffered), title: "Stored in flash, waiting to be sent" },
            { label: "Free heap", value: s.free_heap == null ? DASH : `${fmtNum(s.free_heap, 0)} B` },
            { label: "Heartbeat", value: yesNo(s.heartbeat) },
            { label: "Local control", value: yesNo(s.control_local) },
            { label: "Remote control", value: yesNo(s.control_remote), title: "Control over MQTT enabled at the logger (the portal sends no commands)" },
          ]}
        />
      </div>
    </Card>
  );
}

const INFO_ROWS: [string, string, (x: unknown) => React.ReactNode][] = [
  ["PMAXCHG", "PCS max charge", (x) => v(x, "kW")],
  ["PMAXDIS", "PCS max discharge", (x) => v(x, "kW")],
  ["site_max_charge_kw", "Site max charge", (x) => v(x, "kW")],
  ["site_max_discharge_kw", "Site max discharge", (x) => v(x, "kW")],
  ["site_max_kvar", "Site max reactive", (x) => v(x, "kvar")],
  ["site_max_kva", "Site max apparent", (x) => v(x, "kVA")],
  ["COMMTIMEOUT", "Comm timeout", (x) => v(x, "s", 0)],
  ["OPMODESET", "Operating mode set", decodeMode],
  ["WIRING", "Wiring", decodeWiring],
  ["PHASECTL", "Single-phase control", onOff],
  ["OFFGRIDMODE", "Grid mode", decodeOffGridMode],
  ["ISLANDEN", "Islanding", onOff],
  ["COM2EN", "COM2", onOff],
  ["COM3EN", "COM3", onOff],
  ["HBEN", "Heartbeat", onOff],
];
const SKIP = new Set(["ASN", "DSPVER", "CPLDVER", ...INFO_ROWS.map(([k]) => k)]);

/** Nameplate and settings from the retained info message (units[].info). */
export function PcsInfoCard({ unit }: { unit: PcsUnit | undefined }) {
  const info = unit?.info ?? {};
  const extra = Object.keys(info).filter((k) => !SKIP.has(k));
  const any = unit?.asn || unit?.dsp_ver || unit?.cpld_ver || Object.keys(info).length > 0;
  return (
    <Card>
      <CardHeader title="PCS details" actions={<Sub>{unit?.info_updated_at ? `info of ${fmtDateTime(unit.info_updated_at)}` : "from the info message"}</Sub>} />
      {!any ? (
        <EmptyState icon={<Info className="size-5" />} title="No info message received yet" hint="The logger sends it after start, hourly, and after a settings change." />
      ) : (
        <div className="px-4 pb-4">
          <KvGrid
            cols={3}
            rows={[
              { label: "ASN (serial)", value: raw(unit?.asn ?? info.ASN) },
              { label: "DSP version", value: raw(unit?.dsp_ver ?? info.DSPVER) },
              { label: "CPLD version", value: raw(unit?.cpld_ver ?? info.CPLDVER) },
              ...INFO_ROWS.map(([k, label, render]) => ({ label, value: render(info[k]), title: `${k} = ${raw(info[k])}` })),
              ...extra.map((k) => ({ label: k, value: info[k] !== null && typeof info[k] === "object" ? JSON.stringify(info[k]) : raw(info[k]) })),
            ]}
          />
        </div>
      )}
    </Card>
  );
}
