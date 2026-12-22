"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronRight, Pause, Play, RotateCcw, Square } from "lucide-react";
import { Button, Card, ErrorBanner, PageHeader, SearchInput, Segmented, Skeleton } from "@/components/ui/primitives";
import { DataTable, TableFooter, type Column } from "@/components/ui/DataTable";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { CampaignStatus, CountsBar, JobState } from "@/components/ota/ota-ui";
import { apiPost, useApi } from "@/lib/api";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import type { OtaCampaign, OtaEvent, OtaJob, OtaJobState } from "@/lib/types";

type Filter = "all" | "active" | "failed" | "success" | "queued";
const ACTIVE: OtaJobState[] = ["requested", "downloading", "verifying", "installing", "rebooting"];

export default function CampaignPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: c, error, mutate } = useApi<OtaCampaign>(`/devices/ota/campaigns/${id}/`, {
    refreshInterval: (d) => (d?.status === "running" ? 3000 : d?.status === "paused" ? 10_000 : 0),
  });
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [eventsFor, setEventsFor] = useState<OtaJob | null>(null);

  const jobs = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (c?.jobs ?? []).filter((j) => {
      if (filter === "active" && !ACTIVE.includes(j.state)) return false;
      if (filter === "failed" && j.state !== "failed" && j.state !== "rollback") return false;
      if (filter === "success" && j.state !== "success") return false;
      if (filter === "queued" && j.state !== "queued") return false;
      return !s || [j.device_name, j.serial_number].some((v) => v.toLowerCase().includes(s));
    });
  }, [c, filter, q]);

  async function action(name: "pause" | "resume" | "cancel" | "retry-failed") {
    setBusy(name);
    try {
      await apiPost(`/devices/ota/campaigns/${id}/${name}/`);
      toast("success", { pause: "Campaign paused", resume: "Campaign resumed", cancel: "Campaign cancelled", "retry-failed": "Retrying failed loggers" }[name]);
      setConfirmCancel(false);
      mutate();
    } catch (e) {
      toast("error", "Action not allowed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const failed = (c?.counts.failed ?? 0) + (c?.counts.rollback ?? 0);
  const done = (c?.counts.success ?? 0) + (c?.counts.skipped ?? 0) + failed + (c?.counts.cancelled ?? 0);

  const columns: Column<OtaJob>[] = [
    {
      key: "device",
      header: "Datalogger",
      render: (j) => (
        <span className="flex flex-col">
          <Link href={`/dataloggers/${j.device_id}`} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
            {j.device_name}
          </Link>
          <span className="text-[11px] text-muted">{j.serial_number}</span>
        </span>
      ),
    },
    { key: "state", header: "State", render: (j) => <JobState state={j.state} /> },
    {
      key: "progress",
      header: "Progress",
      render: (j) => (
        <span className="flex min-w-[150px] items-center gap-2">
          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#eef0f5]">
            <span className={`block h-full rounded-full ${j.state === "failed" || j.state === "rollback" ? "bg-red-500" : j.state === "success" ? "bg-green-500" : "bg-blue-500"}`} style={{ width: `${j.progress}%` }} />
          </span>
          <span className="tnum text-[12px] text-muted">
            {j.progress}% · {j.next_chunk}/{j.total_chunks}
          </span>
        </span>
      ),
    },
    { key: "versions", header: "From → reported", render: (j) => <code className="whitespace-nowrap text-[11.5px]">{j.from_version ?? "?"} → {j.reported_version ?? "?"}</code> },
    { key: "attempt", header: "Attempt / resends", className: "tnum text-muted", render: (j) => `${j.attempt} · ${j.resends}` },
    { key: "link", header: "Link", render: (j) => <span className={j.link_state === "online" ? "text-green-700" : "text-red-600"} title={`since ${fmtDateTime(j.link_state_since)}`}>{j.link_state}</span> },
    { key: "error", header: "Error", render: (j) => (j.error ? <span className="text-red-600">{j.error}</span> : <span className="text-faint">—</span>) },
    { key: "activity", header: "Last activity", className: "whitespace-nowrap", render: (j) => <span title={fmtDateTime(j.last_activity_at)}>{j.last_activity_at ? fmtAgo(j.last_activity_at) : "—"}</span> },
    {
      key: "events",
      header: "",
      width: 70,
      render: (j) => (
        <Button size="sm" variant="ghost" onClick={() => setEventsFor(j)}>
          Events
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={c ? c.name : <Skeleton className="h-6 w-56" />}
        actions={
          c && (
            <>
              {c.status === "running" && (
                <Button variant="secondary" loading={busy === "pause"} onClick={() => action("pause")}>
                  <Pause className="size-3.5" /> Pause
                </Button>
              )}
              {c.status === "paused" && (
                <Button variant="secondary" loading={busy === "resume"} onClick={() => action("resume")}>
                  <Play className="size-3.5" /> Resume
                </Button>
              )}
              {failed > 0 && c.status !== "cancelled" && (
                <Button variant="secondary" loading={busy === "retry-failed"} onClick={() => action("retry-failed")}>
                  <RotateCcw className="size-3.5" /> Retry failed ({failed})
                </Button>
              )}
              {(c.status === "running" || c.status === "paused") && (
                <Button variant="danger" onClick={() => setConfirmCancel(true)}>
                  <Square className="size-3.5" /> Cancel
                </Button>
              )}
            </>
          )
        }
      >
        <nav className="mt-0.5 flex items-center gap-1 text-[12px] text-brand-600">
          <Link href="/firmware?tab=campaigns" className="hover:underline">
            Firmware OTA
          </Link>
          <ChevronRight className="size-3 text-faint" />
          <span>Campaign #{id}</span>
        </nav>
      </PageHeader>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}

      {c && (
        <Card className="mb-4 p-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <CampaignStatus status={c.status} />
            <span className="text-[12.5px]">
              Release <code className="font-semibold">{c.release.version}</code> <span className="text-muted">({c.release.embedded_version})</span>
            </span>
            <span className="text-[12.5px] text-muted">
              {c.max_parallel} in parallel · {c.chunk_size} B chunks · {c.skip_if_current ? "skips current" : "re-flashes current"}
            </span>
            <span className="text-[12.5px] text-muted">
              by {c.created_by} · {fmtDateTime(c.created_at)}
            </span>
          </div>
          <CountsBar counts={c.counts} total={c.total} className="mt-4 h-3" />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px]">
            <span>
              <b className="tnum">{done}</b> / {c.total} finished
            </span>
            {(Object.entries(c.counts) as [OtaJobState, number][]).map(([s, n]) => (
              <span key={s} className="inline-flex items-center gap-1.5 text-muted">
                <JobState state={s} /> {n}
              </span>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by datalogger or serial…" className="w-full sm:w-[260px]" />
        <Segmented<Filter>
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All" },
            { value: "active", label: "In progress" },
            { value: "queued", label: "Queued" },
            { value: "failed", label: "Failed" },
            { value: "success", label: "Success" },
          ]}
        />
      </div>
      <DataTable
        columns={columns}
        rows={jobs.slice((page - 1) * 100, page * 100)}
        rowKey={(j) => String(j.id)}
        loading={!c}
        minWidth={1200}
        footer={jobs.length > 100 ? <TableFooter page={page} pageSize={100} total={jobs.length} onPage={setPage} /> : undefined}
      />

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel campaign"
        message="Queued and in-flight jobs will be cancelled. Loggers that already finished keep their new firmware."
        confirmLabel="Cancel campaign"
        loading={busy === "cancel"}
        onConfirm={() => action("cancel")}
        onClose={() => setConfirmCancel(false)}
      />
      <Modal open={!!eventsFor} onClose={() => setEventsFor(null)} title={eventsFor ? `${eventsFor.device_name}: events` : ""} width={560}>
        {eventsFor && <JobEvents campaignId={id} job={eventsFor} />}
      </Modal>
    </div>
  );
}

function JobEvents({ campaignId, job }: { campaignId: number; job: OtaJob }) {
  const { data, error } = useApi<OtaEvent[]>(`/devices/ota/campaigns/${campaignId}/jobs/${job.id}/events/`, { refreshInterval: ACTIVE.includes(job.state) ? 3000 : 0 });
  if (error) return <p className="text-red-600">{error.message}</p>;
  if (!data) return <Skeleton className="h-40 w-full" />;
  return (
    <ol className="relative ml-2 border-l border-line">
      {data.map((e, i) => (
        <li key={i} className="mb-4 ml-4">
          <span className={`absolute -left-[5px] mt-1.5 size-2.5 rounded-full ${e.kind === "failed" || e.kind === "rollback" ? "bg-red-500" : e.kind === "success" ? "bg-green-500" : "bg-brand-400"}`} />
          <div className="flex items-baseline gap-2">
            <span className="font-medium capitalize">{e.kind}</span>
            <span className="text-[11.5px] text-muted">{fmtDateTime(e.at)}</span>
          </div>
          <div className="text-[12.5px] text-ink/80">{e.message}</div>
          {e.detail != null && <pre className="mt-1 overflow-x-auto rounded bg-canvas p-2 text-[11px]">{JSON.stringify(e.detail, null, 2)}</pre>}
        </li>
      ))}
      {!data.length && <li className="ml-4 text-muted">No events yet.</li>}
    </ol>
  );
}
