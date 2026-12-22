import clsx from "clsx";
import { Badge } from "@/components/ui/primitives";
import type { OtaCampaign, OtaJobState } from "@/lib/types";

export const JOB_TONE: Record<OtaJobState, "gray" | "blue" | "sky" | "purple" | "amber" | "green" | "red" | "orange"> = {
  queued: "gray",
  requested: "sky",
  downloading: "blue",
  verifying: "purple",
  installing: "purple",
  rebooting: "amber",
  success: "green",
  failed: "red",
  rollback: "orange",
  cancelled: "gray",
  skipped: "gray",
};
const BAR: Partial<Record<OtaJobState, string>> = {
  success: "bg-green-500",
  failed: "bg-red-500",
  rollback: "bg-orange-500",
  downloading: "bg-blue-500",
  requested: "bg-sky-400",
  verifying: "bg-violet-500",
  installing: "bg-violet-500",
  rebooting: "bg-amber-400",
  skipped: "bg-[#c3c8d2]",
  cancelled: "bg-[#c3c8d2]",
};

export function CampaignStatus({ status }: { status: OtaCampaign["status"] }) {
  const tone = status === "running" ? "blue" : status === "paused" ? "amber" : status === "completed" ? "green" : "gray";
  return (
    <Badge tone={tone} className="capitalize">
      {status === "running" && <span className="mr-1 size-1.5 animate-pulse rounded-full bg-blue-500" />}
      {status}
    </Badge>
  );
}

export function JobState({ state }: { state: OtaJobState }) {
  return (
    <Badge tone={JOB_TONE[state]} className="capitalize">
      {state}
    </Badge>
  );
}

/** Stacked bar of job states. */
export function CountsBar({ counts, total, className }: { counts: OtaCampaign["counts"]; total: number; className?: string }) {
  const order: OtaJobState[] = ["success", "rebooting", "installing", "verifying", "downloading", "requested", "failed", "rollback", "skipped", "cancelled"];
  return (
    <div className={clsx("flex h-2 overflow-hidden rounded-full bg-[#eef0f5]", className)} title={Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(", ")}>
      {order.map((s) => (counts[s] ? <div key={s} className={BAR[s]} style={{ width: `${((counts[s] ?? 0) / Math.max(1, total)) * 100}%` }} /> : null))}
    </div>
  );
}
