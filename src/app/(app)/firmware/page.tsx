"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, FolderUp, Plus, Rocket, ShieldAlert, Upload } from "lucide-react";
import { Badge, Button, EmptyState, ErrorBanner, PageHeader, Segmented, inputClass } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FormField, Modal } from "@/components/ui/Modal";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { toast } from "@/components/ui/Toaster";
import { CampaignStatus, CountsBar } from "@/components/ota/ota-ui";
import { ApiError, apiPost, fetchAllPages, useApi } from "@/lib/api";
import { useIsStaff } from "@/lib/auth";
import { downloadAuthed } from "@/lib/download";
import { fmtBytes, fmtDateTime } from "@/lib/format";
import { resolveDeviceStatus, useNow } from "@/lib/realtime/hooks";
import { useLive } from "@/lib/realtime/store";
import { STATUS } from "@/lib/status";
import useSWR from "swr";
import type { Device, OtaCampaign, OtaRelease } from "@/lib/types";

type Tab = "releases" | "campaigns";

export default function FirmwarePage() {
  return (
    <Suspense>
      <Firmware />
    </Suspense>
  );
}

function Firmware() {
  const staff = useIsStaff();
  const router = useRouter();
  const params = useSearchParams();
  const tab = (params.get("tab") as Tab) || "campaigns";
  const [uploading, setUploading] = useState(false);
  const [launching, setLaunching] = useState<OtaRelease | true | null>(null);

  if (!staff)
    return (
      <div>
        <PageHeader title="Firmware OTA" />
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState title="Staff only" hint="Firmware updates are limited to staff accounts." icon={<ShieldAlert className="size-5" />} />
        </div>
      </div>
    );

  return (
    <div>
      <PageHeader
        title="Firmware OTA"
        actions={
          <>
            <Button variant="secondary" onClick={() => setUploading(true)}>
              <Upload className="size-4" /> Upload Release
            </Button>
            <Button onClick={() => setLaunching(true)}>
              <Rocket className="size-4" /> New Campaign
            </Button>
          </>
        }
      >
        <div className="mt-2">
          <Segmented<Tab>
            value={tab}
            onChange={(t) => router.replace(`/firmware?tab=${t}`)}
            options={[
              { value: "campaigns", label: "Campaigns" },
              { value: "releases", label: "Releases" },
            ]}
          />
        </div>
      </PageHeader>

      {tab === "releases" ? <Releases onLaunch={(r) => setLaunching(r)} /> : <Campaigns />}

      <Modal open={uploading} onClose={() => setUploading(false)} title="Upload firmware release" width={560}>
        {uploading && <UploadForm onDone={() => setUploading(false)} />}
      </Modal>
      <Modal open={!!launching} onClose={() => setLaunching(null)} title="New OTA campaign" width={600}>
        {launching && (
          <CampaignForm
            initialRelease={launching === true ? undefined : launching}
            onCancel={() => setLaunching(null)}
            onCreated={(c) => {
              setLaunching(null);
              router.push(`/firmware/campaigns/${c.id}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ releases
function Releases({ onLaunch }: { onLaunch: (r: OtaRelease) => void }) {
  const { data, error, isLoading, mutate } = useApi<OtaRelease[]>("/devices/ota/releases/");
  const rows = useMemo(() => [...(data ?? [])].sort((a, b) => b.id - a.id), [data]);

  const dl = (path: string, name: string) => downloadAuthed(path, name).catch((e: Error) => toast("error", "Download failed", e.message));

  const columns: Column<OtaRelease>[] = [
    { key: "version", header: "Version", render: (r) => <span className="font-semibold">{r.version}</span> },
    { key: "product", header: "Product", render: (r) => <span className="whitespace-nowrap">{r.product} · {r.hardware_revision}</span> },
    { key: "embedded", header: "Embedded version", render: (r) => <code className="whitespace-nowrap text-[12px]">{r.embedded_version ?? "—"}</code> },
    { key: "chip", header: "Chip", render: (r) => r.chip ?? "—" },
    {
      key: "file",
      header: "Image",
      render: (r) => (
        <span className="flex flex-col">
          <button type="button" onClick={() => dl(`/devices/ota/releases/${r.id}/download/`, r.file_name)} className="inline-flex items-center gap-1 text-left font-medium text-brand-600 hover:underline">
            <Download className="size-3.5" /> {r.file_name}
          </button>
          <span className="text-[11px] text-muted" title={r.sha256}>
            {fmtBytes(r.file_size)} · sha256 {r.sha256.slice(0, 10)}…
          </span>
        </span>
      ),
    },
    {
      key: "assets",
      header: "Assets",
      render: (r) =>
        r.assets.length ? (
          <span className="flex flex-wrap gap-1">
            {r.assets.map((a) => (
              <button key={a.id} type="button" onClick={() => dl(`/devices/ota/releases/${r.id}/assets/${a.id}/download/`, a.file_name)} title={`${a.file_name} · ${fmtBytes(a.file_size)}`}>
                <Badge tone="gray">{a.kind.replace("_", " ")}</Badge>
              </button>
            ))}
          </span>
        ) : (
          <span className="text-faint">—</span>
        ),
    },
    { key: "signed", header: "Signed", render: (r) => (r.signed ? <Badge tone="green">Signed</Badge> : <Badge tone="amber">Unsigned</Badge>) },
    { key: "by", header: "Uploaded", className: "whitespace-nowrap", render: (r) => <span title={r.uploaded_by}>{fmtDateTime(r.created_at)}</span> },
    {
      key: "go",
      header: "",
      sticky: true,
      width: 116,
      render: (r) => (
        <Button size="sm" variant="secondary" onClick={() => onLaunch(r)}>
          <Rocket className="size-3.5" /> Roll out
        </Button>
      ),
    },
  ];

  return (
    <>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable columns={columns} rows={rows} rowKey={(r) => String(r.id)} loading={isLoading} minWidth={1180} empty={<EmptyState title="No releases yet" hint="Upload a .bin, a build folder or a .zip." />} />
    </>
  );
}

function UploadForm({ onDone }: { onDone: () => void }) {
  const { mutate } = useApi<OtaRelease[]>("/devices/ota/releases/");
  const [files, setFiles] = useState<File[]>([]);
  const [f, setF] = useState({ version: "", product: "SOLAR_DATALOGGER", hardware_revision: "V1", notes: "", signature: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);

  async function submit() {
    const errs: Record<string, string> = {};
    if (!files.length) errs.files = "Choose a .bin, a .zip or a build folder";
    if (!f.version.trim()) errs.version = "Version is required";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const fd = new FormData();
    for (const file of files) {
      fd.append("files", file);
      fd.append("paths", (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name);
    }
    for (const [k, v] of Object.entries(f)) if (v.trim()) fd.append(k, v.trim());
    setBusy(true);
    try {
      const rel = await apiPost<OtaRelease>("/devices/ota/releases/", fd);
      toast("success", "Release uploaded", `${rel.version} · ${rel.chip ?? ""} ${rel.embedded_version ?? ""}`);
      mutate();
      onDone();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast("error", "Upload rejected", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <FormField label="Firmware files" required group error={errors.files}>
        <div className="rounded-md border border-dashed border-line bg-subtle p-4 text-center">
          <div className="flex justify-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="size-3.5" /> Choose files
            </Button>
            <Button variant="secondary" size="sm" onClick={() => dirRef.current?.click()}>
              <FolderUp className="size-3.5" /> Choose build folder
            </Button>
          </div>
          <input ref={fileRef} type="file" multiple accept=".bin,.zip,.sig,.json" hidden onChange={(e) => setFiles([...(e.target.files ?? [])])} />
          <input ref={dirRef} type="file" hidden onChange={(e) => setFiles([...(e.target.files ?? [])])} {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} />
          <div className="mt-2 text-[12px] text-muted">
            {files.length ? `${files.length} file(s), ${fmtBytes(files.reduce((s, x) => s + x.size, 0))}: ${files.slice(0, 4).map((x) => x.name).join(", ")}${files.length > 4 ? "…" : ""}` : "App image (.bin), whole build folder, or a .zip"}
          </div>
        </div>
      </FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FormField label="Version" required error={errors.version}>
          <input className={inputClass} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} placeholder="1.7.11" />
        </FormField>
        <FormField label="Product" error={errors.product}>
          <input className={inputClass} value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })} />
        </FormField>
        <FormField label="Hardware revision" error={errors.hardware_revision}>
          <input className={inputClass} value={f.hardware_revision} onChange={(e) => setF({ ...f, hardware_revision: e.target.value })} />
        </FormField>
      </div>
      <FormField label="Notes" error={errors.notes}>
        <textarea className={`${inputClass} h-16 py-1.5`} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </FormField>
      <FormField label="Signature (optional)" error={errors.signature}>
        <input className={inputClass} value={f.signature} onChange={(e) => setF({ ...f, signature: e.target.value })} />
      </FormField>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={submit} loading={busy}>
          Upload
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ campaigns
function Campaigns() {
  const { data, error, isLoading, mutate } = useApi<OtaCampaign[]>("/devices/ota/campaigns/", {
    refreshInterval: (d) => (d?.some((c) => c.status === "running") ? 4000 : 30_000),
  });

  const columns: Column<OtaCampaign>[] = [
    {
      key: "name",
      header: "Campaign",
      render: (c) => (
        <Link href={`/firmware/campaigns/${c.id}`} className="font-medium text-brand-600 hover:underline">
          {c.name}
        </Link>
      ),
    },
    { key: "release", header: "Release", render: (c) => <code className="text-[12px]">{c.release?.version}</code> },
    { key: "status", header: "Status", render: (c) => <CampaignStatus status={c.status} /> },
    {
      key: "progress",
      header: "Progress",
      render: (c) => {
        const done = (c.counts.success ?? 0) + (c.counts.skipped ?? 0);
        return (
          <span className="flex min-w-[200px] items-center gap-2">
            <CountsBar counts={c.counts} total={c.total} className="w-28" />
            <span className="tnum text-[12px] text-muted">
              {done}/{c.total}
              {c.counts.failed ? <span className="text-red-600"> · {c.counts.failed} failed</span> : null}
            </span>
          </span>
        );
      },
    },
    { key: "par", header: "Parallel / chunk", className: "tnum text-muted", render: (c) => `${c.max_parallel} · ${c.chunk_size} B` },
    { key: "by", header: "Started", className: "whitespace-nowrap", render: (c) => <span title={c.created_by}>{fmtDateTime(c.created_at)}</span> },
    { key: "finished", header: "Finished", className: "whitespace-nowrap", render: (c) => fmtDateTime(c.finished_at) },
  ];

  return (
    <>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable columns={columns} rows={data} rowKey={(c) => String(c.id)} loading={isLoading} minWidth={980} empty={<EmptyState title="No campaigns yet" hint="Start one with New Campaign." />} />
      <p className="mt-2 text-[12px] text-faint">Showing the latest 50 campaigns.</p>
    </>
  );
}

function CampaignForm({ initialRelease, onCancel, onCreated }: { initialRelease?: OtaRelease; onCancel: () => void; onCreated: (c: OtaCampaign) => void }) {
  const { data: releases } = useApi<OtaRelease[]>("/devices/ota/releases/");
  // the device picker needs every logger; devices/ pages are fixed at 100, so follow `next`
  const { data: devices, isLoading: loadingDevices } = useSWR<Device[]>("all-devices", () => fetchAllPages<Device>("/devices/devices/?ordering=name", 50), { revalidateOnFocus: false });
  const [release, setRelease] = useState<string[]>(initialRelease ? [String(initialRelease.id)] : []);
  // same status as every other page: newer of REST/socket, aged by the shared grace window
  const now = useNow(15_000);
  const liveDevices = useLive((s) => s.devices);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [chunk, setChunk] = useState(4096);
  const [parallel, setParallel] = useState(5);
  const [skipCurrent, setSkipCurrent] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const rel = releases?.find((r) => String(r.id) === release[0]);
  const targets = all ? (devices?.length ?? 0) : picked.length;
  const alreadyCurrent = rel?.embedded_version ? (devices ?? []).filter((d) => (all || picked.includes(String(d.id))) && d.firmware_reported === rel.embedded_version).length : 0;

  async function submit() {
    const errs: Record<string, string> = {};
    if (!rel) errs.release = "Pick a release";
    if (!all && !picked.length) errs.devices = "Pick at least one datalogger, or target all";
    if (chunk < 256 || chunk > 65536) errs.chunk_size = "256 – 65536";
    if (parallel < 1 || parallel > 500) errs.max_parallel = "1 – 500";
    setErrors(errs);
    if (Object.keys(errs).length || !confirm) return;
    setBusy(true);
    try {
      const body = { release: rel!.id, ...(all ? { all: true } : { devices: picked.map(Number) }), name: name.trim() || undefined, chunk_size: chunk, max_parallel: parallel, skip_if_current: skipCurrent, confirm: true };
      const c = await apiPost<OtaCampaign>("/devices/ota/campaigns/", body);
      toast("success", "Campaign started", `${c.total} logger(s)${c.skipped_busy?.length ? `, ${c.skipped_busy.length} skipped (already updating)` : ""}`);
      onCreated(c);
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast("error", "Campaign not started", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <FormField label="Release" required group error={errors.release}>
        <MultiSelect
          single
          options={(releases ?? []).map((r) => ({ value: String(r.id), label: `${r.version} · ${r.product} ${r.hardware_revision}`, hint: r.embedded_version ?? "" }))}
          value={release}
          onChange={setRelease}
          placeholder="Select a release"
          width={540}
          className="!w-full"
        />
      </FormField>
      <FormField label="Target dataloggers" required group error={errors.devices}>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="accent-brand-500" />
            All dataloggers {devices && <span className="text-muted">({devices.length.toLocaleString("en-IN")})</span>}
          </label>
          {!all && (
            <MultiSelect
              options={(devices ?? []).map((d) => ({ value: String(d.id), label: `${d.name}`, hint: `${d.serial_number} · ${d.firmware_reported ?? "?"} · ${STATUS[resolveDeviceStatus(d, liveDevices[d.id], now).status].label}` }))}
              value={picked}
              onChange={setPicked}
              placeholder={loadingDevices ? "Loading dataloggers…" : "Search and pick dataloggers"}
              width={540}
              className="!w-full"
            />
          )}
        </div>
      </FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FormField label="Name">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={rel ? `${rel.version} rollout` : ""} />
        </FormField>
        <FormField label="Chunk size (bytes)" error={errors.chunk_size}>
          <input className={inputClass} type="number" min={256} max={65536} step={256} value={chunk} onChange={(e) => setChunk(Number(e.target.value))} />
        </FormField>
        <FormField label="Max parallel" error={errors.max_parallel}>
          <input className={inputClass} type="number" min={1} max={500} value={parallel} onChange={(e) => setParallel(Number(e.target.value))} />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-[12.5px]">
        <input type="checkbox" checked={skipCurrent} onChange={(e) => setSkipCurrent(e.target.checked)} className="accent-brand-500" />
        Skip loggers already on this version{skipCurrent && alreadyCurrent ? <span className="text-muted"> ({alreadyCurrent} will be skipped)</span> : null}
      </label>
      <label className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5 accent-brand-500" />
        <span>
          I understand this flashes firmware on <b>{targets.toLocaleString("en-IN")}</b> live datalogger{targets === 1 ? "" : "s"}. Loggers reboot during install; a failed boot rolls back automatically.
        </span>
      </label>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={submit} loading={busy} disabled={!confirm || !targets || !rel}>
          <Plus className="size-4" /> Start campaign
        </Button>
      </div>
    </div>
  );
}
