"use client";

import { Lock, SquareTerminal } from "lucide-react";
import { Badge, EmptyState, ErrorBanner } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { Tone } from "@/components/ui/colors";
import { DASH, fmtDateTime, fmtNum } from "@/lib/format";
import type { PcsCommandLog } from "@/lib/types";
import { usePcsCommands } from "./data";

const STATUS_TONE: Record<string, Tone> = { COMPLETED: "green", QUEUED: "gray", EXECUTING: "blue", REJECTED: "red", FAILED: "red", TIMEOUT: "amber", ABORTED: "amber" };

const valuesText = (x: PcsCommandLog["values"]) => {
  const e = Object.entries(x ?? {}).filter(([, val]) => val != null);
  return e.length ? e.map(([k, val]) => `${k} ${typeof val === "number" ? fmtNum(val, 2) : val}`).join(" · ") : DASH;
};

/**
 * Command RESPONSES the logger published on pcs/<n>/cmd/response, e.g. when someone operated
 * the PCS from the logger's local panel. Read-only by design: a PCS moves real power and
 * commands are only sent with the hardware engineer on site, so there are no buttons here.
 */
export function PcsCommands({ id, pcsId }: { id: number; pcsId: number | null }) {
  const { data, error, isLoading, mutate } = usePcsCommands(id, pcsId);
  const columns: Column<PcsCommandLog>[] = [
    { key: "when", header: "When", className: "whitespace-nowrap text-muted", render: (r) => <span title={r.received_at ? `received ${fmtDateTime(r.received_at)}` : undefined}>{fmtDateTime(r.timestamp ?? r.received_at)}</span> },
    { key: "cmd", header: "Command", className: "whitespace-nowrap font-medium", render: (r) => r.cmd || DASH },
    { key: "source", header: "Source", className: "text-muted", render: (r) => r.cmd_source || DASH },
    { key: "status", header: "Status", render: (r) => (r.status ? <Badge tone={STATUS_TONE[r.status.toUpperCase()] ?? "gray"}>{r.status}</Badge> : DASH) },
    { key: "stage", header: "Stage", className: "text-muted", render: (r) => r.stage || DASH },
    { key: "text", header: "Message", className: "max-w-[22rem]", render: (r) => r.text || DASH },
    { key: "dur", header: "Duration", className: "tnum whitespace-nowrap text-muted", render: (r) => (r.duration_ms == null ? DASH : fmtNum(r.duration_ms / 1000, 1, "s")) },
    { key: "values", header: "Values", className: "tnum text-[12px] text-muted", render: (r) => valuesText(r.values) },
    { key: "id", header: "Id", className: "tnum text-[11px] text-faint", render: (r) => r.msgid || DASH },
  ];
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold">Command history</h3>
        <span className="text-[12px] text-muted">every step the logger reported · a command is done only at COMPLETED</span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line bg-chip px-2 py-[1px] text-[11px] font-medium text-muted">
          <Lock className="size-3" /> Read-only: the portal sends no PCS commands
        </span>
      </div>
      {error && (
        <div className="mb-2">
          <ErrorBanner error={error} onRetry={() => mutate()} />
        </div>
      )}
      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(r) => `${r.msgid}-${r.status}-${r.stage}-${r.received_at ?? r.timestamp}`}
        loading={isLoading}
        minWidth={980}
        empty={<EmptyState icon={<SquareTerminal className="size-5" />} title="No command responses logged" hint="Responses appear when the PCS is operated, e.g. from the logger's local panel." />}
      />
    </div>
  );
}
