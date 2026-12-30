"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR, { mutate as mutateGlobal } from "swr";
import clsx from "clsx";
import { Activity, Building, Database, KeyRound, Mail, Monitor, Moon, Phone, Radio, Sun, User } from "lucide-react";
import { Button, PageHeader, Segmented, inputClass } from "@/components/ui/primitives";
import { FormField } from "@/components/ui/Modal";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { toast } from "@/components/ui/Toaster";
import { ApiError, apiPatch, fetchAllPages, useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { DASH, fmtAgo, fmtDateTime } from "@/lib/format";
import { useNow, useSocketState } from "@/lib/realtime/hooks";
import { useLive } from "@/lib/realtime/store";
import { isBackendDown, useHealthSnapshot } from "@/lib/health";
import { setScalePref, setThemePref, usePrefs, type ThemePref } from "@/lib/preferences";
import type { Device, UnitsResponse } from "@/lib/types";

/** Every datalogger for the pickers (devices/ is fixed at 100 per page, so follow `next`). */
function useAllDevices() {
  return useSWR<Device[]>("all-devices", () => fetchAllPages<Device>("/devices/devices/?ordering=name", 50), { revalidateOnFocus: false });
}

/** Refresh every cached view that shows logger or inverter names. */
function refreshNames() {
  mutateGlobal("all-devices");
  mutateGlobal((k) => typeof k === "string" && (k.startsWith("/devices/devices/") || k.startsWith("/devices/devices?")));
}

/** Form rows: one column on phones, two on tablets, four on wide screens (fields fill their cell). */
const FIELDS_GRID = "grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-4";
/** Full-width save button on phones, natural width from tablet up. */
const SAVE_BTN = "mt-3 w-full sm:w-auto";

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Profile />
        <SystemHealth />
      </div>
      <DeviceNames />
      <InverterNames />
      <Appearance />
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface shadow-card">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-[13.5px] font-semibold">{title}</h2>
        <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p>
      </div>
      <div className="px-4 py-4">{children}</div>
    </section>
  );
}

function InfoRow({ icon: Icon, label, value, tone, title }: { icon: typeof User; label: string; value: React.ReactNode; tone?: "ok" | "warn" | "bad"; title?: string }) {
  return (
    <div className="flex items-center gap-2.5 py-[7px]" title={title}>
      <Icon className="size-3.5 shrink-0 text-faint" />
      <span className="shrink-0 text-[12.5px] text-muted">{label}</span>
      <span
        className={clsx(
          "ml-auto min-w-0 truncate text-right text-[12.5px] font-semibold",
          tone === "ok" ? "text-green-700" : tone === "warn" ? "text-amber-700" : tone === "bad" ? "text-red-600" : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ profile
function Profile() {
  const user = useAuth((s) => s.user);
  return (
    <Section title="Profile" subtitle="Your portal account">
      <div className="-my-1.5">
        <InfoRow icon={User} label="Name" value={user?.name || DASH} />
        <InfoRow icon={Mail} label="Email" value={user?.email ?? DASH} />
        <InfoRow icon={KeyRound} label="Role" value={<>{user?.role ?? DASH}{user?.is_staff && <span className="ml-1.5 rounded bg-brand-50 px-1.5 text-[10.5px] font-semibold text-brand-700">Staff</span>}</>} />
        <InfoRow icon={Building} label="Department" value={user?.department || DASH} />
        <InfoRow icon={Phone} label="Contact" value={user?.contact_number || DASH} />
      </div>
    </Section>
  );
}

// ------------------------------------------------------------------ system health
const SOCKET_LABEL: Record<string, [string, "ok" | "warn" | "bad"]> = {
  open: ["Connected", "ok"],
  connecting: ["Connecting…", "warn"],
  reconnecting: ["Reconnecting…", "warn"],
  unavailable: ["Unavailable (polling)", "bad"],
  offline: ["No network", "bad"],
  idle: ["Not started", "warn"],
};

function SystemHealth() {
  const socketState = useSocketState();
  const lastPush = useLive((s) => s.lastPushAt);
  const now = useNow(5000);
  const { data: mqtt, error: mqttErr } = useApi<{ connected: boolean; last_message: string | null; queue_depth: number | null }>("/devices/mqtt/health/", { refreshInterval: 15_000 });
  const { data: db, error: dbErr } = useApi<{ database: string }>("/devices/health/db/", { refreshInterval: 30_000 });
  const [streamLabel, streamTone] = SOCKET_LABEL[socketState] ?? ["Unknown", "warn"];
  const dbOk = db?.database?.toLowerCase() === "ok";
  // shares the pop-up notifier's poll (no extra requests); empty until its first answer
  const { data: health } = useHealthSnapshot();
  const pipe = health?.ok ? health.data.pipeline : null;

  return (
    <Section title="System health" subtitle="Backend and ingestion status">
      <div className="-my-1.5">
        <InfoRow icon={Radio} label="Live stream" value={streamLabel} tone={streamTone} />
        <InfoRow icon={Radio} label="Last push" value={lastPush ? fmtAgo(lastPush, now || Date.now()) : DASH} title={lastPush ? fmtDateTime(lastPush) : "No live update received yet in this session"} />
        <InfoRow
          icon={Radio}
          label="MQTT broker"
          // MQTT runs in a separate worker, so the API process always reports false: not an outage
          value={mqttErr ? "Unknown" : !mqtt ? "…" : mqtt.connected ? "Connected" : "Not connected in this process"}
          tone={mqttErr ? "bad" : mqtt?.connected ? "ok" : "warn"}
          title={mqtt && !mqtt.connected ? "MQTT runs in a separate worker; the API process always reports false. Not an outage." : mqtt?.last_message ? `Last message ${fmtDateTime(mqtt.last_message)}` : undefined}
        />
        <InfoRow
          icon={Database}
          label="Ingestion queue"
          value={mqttErr ? DASH : mqtt?.queue_depth == null ? DASH : `${mqtt.queue_depth.toLocaleString("en-IN")} message(s)`}
        />
        <InfoRow icon={Database} label="Database" value={dbErr ? "Unreachable" : !db ? "…" : dbOk ? "OK" : db.database} tone={dbErr ? "bad" : !db ? undefined : dbOk ? "ok" : "bad"} />
        <InfoRow
          icon={Activity}
          label="Data pipeline"
          value={pipe ? (pipe.status === "ok" ? "OK" : pipe.status === "down" ? "Down" : "Degraded") : isBackendDown(health) ? "Unreachable" : health && !health.ok ? "Not available" : "…"}
          tone={pipe ? (pipe.status === "ok" ? "ok" : pipe.status === "down" ? "bad" : "warn") : isBackendDown(health) ? "bad" : undefined}
          title={pipe ? `MQTT worker ${pipe.mqtt_worker} · broker ${pipe.broker} · HiveMQ bridge ${pipe.bridge} · cloud ${pipe.cloud}${pipe.last_message_at ? ` · last message ${fmtDateTime(pipe.last_message_at)}` : ""}` : undefined}
        />
        <InfoRow
          icon={Activity}
          label="Connection issues"
          value={health?.ok ? (health.data.issue_count === 0 ? "None" : `${health.data.issue_count} (${health.data.pipeline.issues.length} server, ${health.data.issue_count - health.data.pipeline.issues.length} logger)`) : DASH}
          tone={health?.ok ? (health.data.issue_count === 0 ? "ok" : "warn") : undefined}
        />
      </div>
    </Section>
  );
}

function DevicePicker({ value, onChange, devices, loading }: { value: string[]; onChange: (v: string[]) => void; devices: Device[] | undefined; loading: boolean }) {
  return (
    <MultiSelect
      single
      options={(devices ?? []).map((d) => ({ value: String(d.id), label: d.name, hint: d.serial_number }))}
      value={value}
      onChange={onChange}
      placeholder={loading ? "Loading devices…" : "Select a device"}
      width={240}
      className="!w-full"
    />
  );
}

// ------------------------------------------------------------------ device names
function DeviceNames() {
  const { data: devices, isLoading } = useAllDevices();
  const [pick, setPick] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const device = devices?.find((d) => String(d.id) === pick[0]);

  useEffect(() => {
    setName(device?.name ?? "");
    setError(undefined);
  }, [device?.id, device?.name]);

  const trimmed = name.trim();
  const canSave = !!device && !!trimmed && trimmed !== device.name;

  async function save() {
    if (!device) return;
    if (!trimmed) return setError("Name can't be empty");
    setSaving(true);
    try {
      await apiPatch(`/devices/devices/${device.id}/`, { name: trimmed });
      toast("success", "Device renamed", `${device.serial_number} is now “${trimmed}”`);
      refreshNames();
    } catch (e) {
      setError(e instanceof ApiError ? (e.fields.name ?? e.message) : (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section title="Device names" subtitle="Choose a device and edit the name shown across the portal">
      <div className={FIELDS_GRID}>
        <FormField label="Device" group>
          <DevicePicker value={pick} onChange={setPick} devices={devices} loading={isLoading} />
        </FormField>
        <FormField label="Device name" error={error}>
          <input
            className={inputClass}
            value={name}
            disabled={!device}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
            onKeyDown={(e) => e.key === "Enter" && canSave && save()}
            placeholder={device ? "" : "Select a device first"}
          />
        </FormField>
      </div>
      <Button className={SAVE_BTN} onClick={save} loading={saving} disabled={!canSave}>
        Save device name
      </Button>
    </Section>
  );
}

// ------------------------------------------------------------------ inverter names
function InverterNames() {
  const { data: devices, isLoading } = useAllDevices();
  const [pick, setPick] = useState<string[]>([]);
  const [unitId, setUnitId] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const deviceId = pick[0];
  const { data: units, mutate } = useApi<UnitsResponse>(deviceId ? `/devices/devices/${deviceId}/units/` : null);
  const unit = units?.units.find((u) => String(u.unit_id) === unitId);

  useEffect(() => setUnitId(""), [deviceId]);
  useEffect(() => {
    setName(unit?.name ?? "");
    setError(undefined);
  }, [unit?.unit_id, unit?.name]);

  const trimmed = name.trim();
  const canSave = !!unit && trimmed !== unit.name && trimmed.length <= 80;

  async function save() {
    if (!unit || !deviceId) return;
    setSaving(true);
    try {
      const res = await apiPatch<{ name?: string }>(`/devices/devices/${deviceId}/units/${unit.unit_id}/rename/`, { name: trimmed });
      const shown = res?.name || trimmed || `Inverter ${unit.unit_id}`;
      toast("success", "Inverter renamed", trimmed ? `Now shown as “${shown}”` : `Reset to “${shown}”`);
      mutate();
      refreshNames();
    } catch (e) {
      setError(e instanceof ApiError ? (e.fields.name ?? e.message) : (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section title="Inverter names" subtitle="Give any inverter a name of its own; it replaces “Inverter N” across the portal">
      <div className={FIELDS_GRID}>
        <FormField label="Device" group>
          <DevicePicker value={pick} onChange={setPick} devices={devices} loading={isLoading} />
        </FormField>
        <FormField label="Inverter">
          <select className={inputClass} value={unitId} onChange={(e) => setUnitId(e.target.value)} disabled={!deviceId || !units}>
            <option value="">{!deviceId ? "Select a device first" : !units ? "Loading…" : units.units.length ? "Select an inverter" : "No inverters on this device"}</option>
            {units?.units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.name} (#{u.unit_id})
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Inverter name" error={error}>
          <input
            className={inputClass}
            value={name}
            disabled={!unit}
            maxLength={80}
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
            onKeyDown={(e) => e.key === "Enter" && canSave && save()}
            placeholder={unit ? `Inverter ${unit.unit_id}` : ""}
          />
        </FormField>
      </div>
      {unit && <p className="mt-1 text-[11.5px] text-muted">Leave empty to reset to “Inverter {unit.unit_id}”. Up to 80 characters.</p>}
      <Button className={SAVE_BTN} onClick={save} loading={saving} disabled={!canSave}>
        Save inverter name
      </Button>
    </Section>
  );
}

// ------------------------------------------------------------------ appearance
const SIZES = ["auto", "100", "90", "80", "67"] as const;

function Appearance() {
  const theme = usePrefs((s) => s.theme);
  const scale = usePrefs((s) => s.scale);
  const effective = usePrefs((s) => s.effectiveScale);
  const sizeOptions = useMemo(() => SIZES.map((s) => ({ value: s as string, label: s === "auto" ? "Auto" : `${s}%` })), []);

  return (
    <Section title="Appearance" subtitle="Applies to this browser only">
      <div className="divide-y divide-line">
        <Row
          title="Colour theme"
          hint="Light is the default. Dark suits a control room or a night shift; System follows your operating system and switches with it. The sign-in page always uses Light."
          control={
            <Segmented<ThemePref>
              value={theme}
              onChange={setThemePref}
              options={[
                { value: "light", label: <><Sun className="size-3.5" /> Light</> },
                { value: "dark", label: <><Moon className="size-3.5" /> Dark</> },
                { value: "system", label: <><Monitor className="size-3.5" /> System</> },
              ]}
            />
          }
        />
        <Row
          title="Display size"
          hint={
            <>
              Auto makes the UI more compact as the screen gets bigger (90% from 1440px, 85% from 1680px, 80% from 1920px, 67% on smart-TV browsers). Pick a fixed size to override it. Tip: open the portal with{" "}
              <code className="rounded bg-chip px-1 text-[11px] text-ink">?scale=80</code> to set it from a TV remote.
              {scale === "auto" && <span className="text-ink"> Currently {effective}%.</span>}
            </>
          }
          control={<Segmented<string> value={SIZES.includes(scale as (typeof SIZES)[number]) ? scale : ""} onChange={setScalePref} options={sizeOptions} />}
        />
      </div>
    </Section>
  );
}

function Row({ title, hint, control }: { title: string; hint: React.ReactNode; control: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-full md:basis-[420px]">
        <div className="text-[13px] font-medium">{title}</div>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{hint}</p>
      </div>
      {/* on phones the control drops under the text and can scroll sideways if it ever gets too wide */}
      <div className="max-w-full shrink-0 overflow-x-auto">{control}</div>
    </div>
  );
}
