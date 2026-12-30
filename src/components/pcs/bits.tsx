"use client";

import clsx from "clsx";
import { OctagonAlert } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { STATUS } from "@/lib/status";
import { DASH, fmtNum } from "@/lib/format";
import { flow, isManufacturer, pcsState, resetInfo, type PcsConn } from "@/lib/pcs";

/** Connection pill in the app's status vocabulary, with PCS wording ("No PCS data" for stale). */
export function PcsConnPill({ conn }: { conn: PcsConn }) {
  const ui = STATUS[conn.status];
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-[1px] text-[11px] font-medium", ui.pill)} title={conn.reason}>
      <span className={clsx("size-1.5 rounded-full", ui.dot, conn.status === "live" && "live-dot")} />
      {conn.label}
    </span>
  );
}

export function PcsStateBadge({ ist, state }: { ist?: unknown; state?: unknown }) {
  const s = pcsState(ist, state);
  if (!s.raw) return <span className="text-faint">{DASH}</span>;
  return (
    <Badge tone={s.tone} className="cursor-default">
      <span title={s.raw}>{s.label}</span>
    </Badge>
  );
}

/**
 * Signed PCS power / battery current: absolute value plus the direction word
 * (+ = discharge, − = charge), so "−30" is never misread.
 */
export function Flow({ value, unit = "kW", digits = 2, className }: { value: unknown; unit?: string; digits?: number; className?: string }) {
  const f = flow(value);
  if (f.abs == null) return <span className="text-faint">{DASH}</span>;
  return (
    <span className={clsx("tnum inline-flex items-baseline gap-1.5 whitespace-nowrap", className)} title="+ discharge / − charge">
      {fmtNum(f.abs, digits, unit)}
      <span className={clsx("text-[11px] font-medium", f.word === "discharge" ? "text-orange-600" : f.word === "charge" ? "text-green-700" : "text-muted")}>{f.word}</span>
    </span>
  );
}

export function ResetBadge({ reset }: { reset: string | null | undefined }) {
  const r = resetInfo(reset);
  return (
    <Badge tone={r.tone}>
      <span title={r.hint}>{r.label}</span>
    </Badge>
  );
}

/**
 * Fixed dark red with white text in both themes (the dark theme remaps red-600 to a light
 * shade), because this is the most safety-critical label on the page.
 */
export function DoNotReset({ reset }: { reset: string | null | undefined }) {
  if (!isManufacturer(reset)) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded bg-[#b91c1c] px-1.5 py-[1px] text-[10.5px] font-bold uppercase tracking-wide text-white">
      <OctagonAlert className="size-3" aria-hidden /> Do not reset
    </span>
  );
}

export interface KvRow {
  label: string;
  value: React.ReactNode;
  title?: string;
}

/** Label / value grid, the PCS panels' equivalent of <Field>. */
export function KvGrid({ rows, cols = 2 }: { rows: KvRow[]; cols?: 2 | 3 }) {
  return (
    <dl className={clsx("grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2", cols === 3 && "xl:grid-cols-3")}>
      {rows.map((r) => (
        <div key={r.label} className="min-w-0" title={r.title}>
          <dt className="text-[11.5px] text-muted">{r.label}</dt>
          <dd className="tnum mt-0.5 break-words text-[13px] font-semibold">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Small per-phase table styled like the energy-meter "Per Phase" card. */
export function PhaseTable({ head, rows, minWidth = 420 }: { head: string[]; rows: { label: string; cells: React.ReactNode[] }[]; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left" style={{ minWidth }}>
        <thead>
          <tr className="bg-thead text-[12px]">
            <th className="h-9 pl-4 pr-3 font-semibold">Phase</th>
            {head.map((h) => (
              <th key={h} className="px-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <td className="h-10 pl-4 pr-3 font-medium">{r.label}</td>
              {r.cells.map((c, i) => (
                <td key={head[i]} className="tnum px-3 text-[12.5px]">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
