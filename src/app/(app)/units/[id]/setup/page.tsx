"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import clsx from "clsx";
import { Binary, Info } from "lucide-react";
import { Button, ErrorBanner, Skeleton } from "@/components/ui/primitives";
import { toast } from "@/components/ui/Toaster";
import { useApi } from "@/lib/api";
import { getRealtime } from "@/lib/realtime/client";
import { useConnectionState, useUnitLive } from "@/lib/realtime/hooks";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import type { ControlState } from "@/lib/types";
import { useUnit } from "../useUnit";

type Status = { state: "idle" | "pending" | "success" | "error"; message?: string; at?: number };

export default function SetupPage() {
  const { id } = useParams<{ id: string }>();
  const { data: unit } = useUnit(id);
  const live = useUnitLive(id, unit?.live);
  const { data: controls, error, mutate } = useApi<ControlState[]>(`/api/units/${id}/controls`);

  return (
    <div>
      <h2 className="mb-3 text-[15px] font-semibold">Setup and Control</h2>
      {live && !live.online && (
        <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-800">
          This unit is offline. Commands can&apos;t be delivered until its data logger reconnects.
        </div>
      )}
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {controls
          ? controls.map((c) => <ControlCard key={c.key} unitId={id} control={c} disabled={live ? !live.online : false} onApplied={() => mutate()} />)
          : Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="space-y-3 rounded-lg border border-line bg-white p-4">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ))}
      </div>
    </div>
  );
}

function ControlCard({ unitId, control: c, disabled, onApplied }: { unitId: string; control: ControlState; disabled: boolean; onApplied: () => void }) {
  const [value, setValue] = useState(c.value == null ? "" : String(c.value));
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const conn = useConnectionState();
  const noData = c.value == null;

  const invalid =
    c.input === "number" && value !== "" && (Number.isNaN(Number(value)) || Number(value) < c.min || Number(value) > c.max) ? `Allowed range ${c.min} – ${c.max}` : null;

  async function apply() {
    if (value === "" || invalid) return;
    setStatus({ state: "pending" });
    try {
      const ack = await getRealtime().request<{ value?: unknown }>({ type: "command", unitId, key: c.key, value: c.input === "number" ? Number(value) : value });
      if (ack.ok) {
        setStatus({ state: "success", at: Date.now() });
        toast("success", `${c.name} updated`, `Unit ${unitId} acknowledged ${value}${c.unit ? " " + c.unit : ""}`);
        onApplied();
      } else {
        setStatus({ state: "error", message: ack.error, at: Date.now() });
        toast("error", `${c.name} not applied`, ack.error);
      }
    } catch (e) {
      setStatus({ state: "error", message: (e as Error).message, at: Date.now() });
      toast("error", `${c.name} not applied`, (e as Error).message);
    }
  }

  return (
    <div className="flex flex-col rounded-lg border border-line bg-white p-4 shadow-card">
      <div className="mb-2.5 text-[13px] font-semibold">{c.name}</div>
      {c.input === "enum" ? (
        <select
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={clsx("h-8 rounded-md border bg-white px-2.5 text-[12.5px] outline-none focus:ring-2 focus:ring-brand-100", noData && !value ? "border-red-300" : "border-line focus:border-brand-400")}
        >
          {!value && <option value="">Select…</option>}
          {c.options?.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <div className={clsx("flex h-8 overflow-hidden rounded-md border focus-within:ring-2 focus-within:ring-brand-100", invalid || (noData && !value) ? "border-red-300" : "border-line focus-within:border-brand-400")}>
          <span className="grid w-8 place-items-center text-brand-500">
            <Binary className="size-3.5" />
          </span>
          <input
            type="number"
            inputMode="decimal"
            step={c.step}
            min={c.min}
            max={c.max}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            placeholder="e.g. 1"
            className="tnum min-w-0 flex-1 bg-transparent pr-2 text-[12.5px] outline-none placeholder:text-faint"
            aria-label={c.name}
          />
          {c.unit && <span className="grid min-w-9 place-items-center border-l border-line bg-[#fafbfd] px-2 text-[12px] text-muted">{c.unit}</span>}
        </div>
      )}
      <div className="mt-1 h-4 text-[11.5px]">
        {invalid ? <span className="text-red-600">{invalid}</span> : noData && <span className="text-red-500">No Data Available</span>}
      </div>
      <div className="mt-auto flex items-center gap-2 pt-2">
        <StatusLine status={status} control={c} />
        <Button
          size="sm"
          className="ml-auto min-w-14"
          onClick={apply}
          loading={status.state === "pending"}
          disabled={disabled || conn !== "open" || value === "" || !!invalid || String(c.value ?? "") === value}
          title={disabled ? "Unit offline" : conn !== "open" ? "Not connected" : undefined}
        >
          Set
        </Button>
      </div>
    </div>
  );
}

function StatusLine({ status, control }: { status: Status; control: ControlState }) {
  const text =
    status.state === "pending"
      ? "Sending to device…"
      : status.state === "success"
        ? `Applied ${fmtAgo(status.at)}`
        : status.state === "error"
          ? status.message ?? "Failed"
          : control.updatedAt
            ? `Last set ${fmtDateTime(control.updatedAt)}`
            : "No Status";
  return (
    <span
      className={clsx(
        "inline-flex min-w-0 items-center gap-1 truncate text-[11.5px]",
        status.state === "success" ? "text-green-700" : status.state === "error" ? "text-red-600" : status.state === "pending" ? "text-brand-600" : "text-muted",
      )}
      title={text}
    >
      <span className="truncate">{text}</span>
      {status.state === "idle" && <Info className="size-3 shrink-0 text-faint" />}
    </span>
  );
}
