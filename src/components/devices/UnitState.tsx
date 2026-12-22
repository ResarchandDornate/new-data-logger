import clsx from "clsx";

const MAP: Record<string, string> = {
  online: "border-green-200 bg-green-50 text-green-700",
  fault: "border-red-200 bg-red-50 text-red-600",
  offline: "border-line bg-chip text-muted",
};

/**
 * Inverter state badge. Pass the presence from useUnitPresence() (shared 25-minute grace rule);
 * falls back to the backend's units/ state while recent readings are loading.
 */
export function UnitState({ state, reason }: { state: string; reason?: string | null }) {
  const cls = MAP[state] ?? "border-amber-200 bg-amber-50 text-amber-700";
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-[1px] text-[11px] font-medium capitalize", cls)} title={reason ? reason.replace(/_/g, " ") : undefined}>
      <span className={clsx("size-1.5 rounded-full", state === "online" ? "bg-green-500" : state === "fault" ? "bg-red-500" : state === "offline" ? "bg-faint" : "bg-amber-400")} />
      {state}
    </span>
  );
}
