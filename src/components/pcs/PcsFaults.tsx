"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { ShieldCheck } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, ErrorBanner, Skeleton } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { DASH, fmtDateTime, num } from "@/lib/format";
import { activeFaults, FAULT_WORDS, hexWord, isManufacturer, resetInfo } from "@/lib/pcs";
import type { PcsEvent } from "@/lib/types";
import { DoNotReset, ResetBadge } from "./bits";
import { usePcsFaults } from "./data";

/** `since` / `first_seen` arrive as the logger's local "YYYY-MM-DD HH:MM:SS" text: shown as sent. */
const localText = (x: string | null | undefined) => x || DASH;

/**
 * Faults of one PCS: what is active now (the retained fault message, with EVERY set bit of
 * FW1..FW8 decoded through the fault table, so faults that did not fit the 960-byte message
 * still get a name) and the raised / cleared history. Read-only: there is no reset button.
 */
export function PcsFaults({ id, pcsId }: { id: number; pcsId: number | null }) {
  const { data, error, isLoading, mutate } = usePcsFaults(id, pcsId);
  const state = data?.fault_state ?? null;
  const words = state?.fw ?? [];
  const active = useMemo(() => activeFaults(state?.active, state?.fw), [state]);
  const notShown = num(state?.not_shown) ?? 0;

  const columns: Column<PcsEvent>[] = [
    { key: "when", header: "When", className: "whitespace-nowrap text-muted", render: (e) => fmtDateTime(e.timestamp) },
    {
      key: "event",
      header: "Event",
      render: (e) => (e.event === "FAULT_RAISED" ? <Badge tone="red">Raised</Badge> : e.event === "FAULT_CLEARED" ? <Badge tone="green">Cleared</Badge> : <Badge>{e.event || DASH}</Badge>),
    },
    { key: "code", header: "Code", className: "tnum whitespace-nowrap text-muted", render: (e) => e.code || DASH },
    {
      key: "fault",
      header: "Fault",
      render: (e) => (
        <span title={e.what_to_do ?? undefined}>
          {e.name || `Unknown fault ${e.code}`}
          {e.word && <span className="block text-[11px] text-faint">{e.word}</span>}
        </span>
      ),
    },
    { key: "reset", header: "Reset", render: (e) => (e.reset ? <ResetBadge reset={e.reset} /> : DASH) },
    { key: "first", header: "First seen", className: "whitespace-nowrap text-muted", render: (e) => localText(e.first_seen) },
    { key: "cleared", header: "Cleared", className: "whitespace-nowrap text-muted", render: (e) => localText(e.cleared) },
  ];

  return (
    <div className="space-y-4">
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader
            title={<>Active faults {state && <Badge tone={active.length ? "red" : "green"}>{active.length}</Badge>}</>}
            actions={<span className="text-[12px] text-muted">{state ? `message of ${fmtDateTime(state.timestamp || state.updated_at)}` : ""}</span>}
          />
          <div className="space-y-4 px-4 pb-4">
            {isLoading && !data ? (
              <Skeleton className="h-24 w-full" />
            ) : active.length === 0 ? (
              <EmptyState icon={<ShieldCheck className="size-5" />} title={state ? "No active faults" : "No fault message received yet"} hint={state ? "All eight fault words read zero." : undefined} />
            ) : (
              <ul className="space-y-2">
                {active.map((f) => {
                  const mfr = isManufacturer(f.reset);
                  return (
                    <li key={f.code} className={clsx("rounded-md border px-3 py-2.5", mfr ? "border-red-200 bg-red-50" : "border-amber-100 bg-amber-50")}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tnum text-[11.5px] font-semibold text-muted">{f.code}</span>
                        <span className="text-[13px] font-semibold">{f.name || `Unknown fault ${f.code}`}</span>
                        <ResetBadge reset={f.reset} />
                        <DoNotReset reset={f.reset} />
                        {f.fromWordsOnly && <Badge tone="gray">from fault word</Badge>}
                      </div>
                      <p className={clsx("mt-1 text-[12px]", mfr ? "font-semibold text-red-700" : "text-ink/80")}>{f.what_to_do || resetInfo(f.reset).hint}</p>
                      <p className="mt-1 text-[11px] text-faint">
                        {f.since ? `Since ${localText(f.since)}` : "Not listed in the message"}
                        {f.group ? ` · ${f.group}` : ""}
                        {f.register ? ` · ${f.register}${f.bit != null ? ` bit ${f.bit}` : ""}` : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            {notShown > 0 && (
              <p className="text-[12px] font-medium text-amber-700">
                {notShown} active fault{notShown > 1 ? "s" : ""} did not fit in the logger&apos;s message; they are decoded above from the fault words.
              </p>
            )}
            <div>
              <div className="mb-2 text-[11.5px] font-medium text-muted">Fault words</div>
              <div className="grid grid-cols-4 gap-2">
                {FAULT_WORDS.map((w, i) => {
                  const n = num(words[i]);
                  return (
                    <div key={w.label} className={clsx("rounded-md border px-2.5 py-1.5", n ? "border-red-200 bg-red-50" : "border-line bg-subtle")} title={`${w.label} = ${w.register} ${w.group}`}>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">
                        {w.label} <span className="font-normal text-faint">{w.register}</span>
                      </div>
                      <div className={clsx("tnum text-[12.5px] font-semibold", n ? "text-red-600" : n === 0 ? "text-ink/80" : "text-faint")}>{hexWord(words[i])}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>

        <div className="xl:col-span-3">
          <div className="mb-2 flex items-center gap-2">
            <h3 className="text-[14px] font-semibold">Fault history</h3>
            <span className="text-[12px] text-muted">{data ? `${data.events.length} event(s) · newest first` : ""}</span>
          </div>
          <DataTable
            columns={columns}
            rows={data?.events}
            rowKey={(e) => `${e.code}-${e.event}-${e.timestamp}-${e.received_at ?? ""}`}
            loading={isLoading}
            minWidth={760}
            empty={<EmptyState icon={<ShieldCheck className="size-5" />} title="No fault events recorded" />}
          />
        </div>
      </div>
    </div>
  );
}
