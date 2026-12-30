"use client";

import Link from "next/link";
import { Clock, Cpu, Microchip, Router, Thermometer, TriangleAlert, Wifi, WifiOff } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { Card, CardHeader, Field, Skeleton } from "@/components/ui/primitives";
import { CopyText, MiniStat } from "@/components/ui/CopyText";
import { PowerGauge } from "@/components/charts/PowerGauge";
import { EnergySummaryCard, GenerationCard } from "@/components/charts/cards";
import { useDeviceStatus, useNow, usePollMs } from "@/lib/realtime/hooks";
import { DASH, energyParts, fmtAgo, fmtDate, fmtDateTime, fmtNum, fmtPower, num, powerParts } from "@/lib/format";
import { countUnitsOnline } from "@/lib/unitPresence";
import { graceMinutes } from "@/lib/status";
import { useDevice, useDeviceId, useSiteSummary, useUnitPresence, useUnits } from "./data";

const Unit = ({ children }: { children: React.ReactNode }) => <span className="text-[12px] font-medium text-muted">{children}</span>;

export default function DataloggerDetails() {
  const id = useDeviceId();
  const poll = usePollMs();
  const { data: device } = useDevice(id);
  const { data: site } = useSiteSummary(id);
  const { data: units } = useUnits(id);
  const presence = useUnitPresence(id);
  const { heardAt } = useDeviceStatus(device);
  // shared grace rule: inverters at 0 W count as online until the grace window (25 min) of continuous zero
  const unitsOnline = units ? countUnitsOnline(units.units, presence) : site?.units_online;
  const grace = graceMinutes(units?.online_grace_minutes ?? site?.online_grace_minutes ?? device?.online_grace_minutes);
  const unitsTotal = units?.unit_count ?? site?.unit_count;
  const now = useNow(5000);

  // capacity on the logger is in kW; fall back to the inverters' rated kW
  const ratedKw = units?.units.reduce((s, u) => s + (u.rated_kw ?? 0), 0) || null;
  const capacityW = ((num(device?.capacity) || ratedKw) ?? 0) * 1000;
  const power = site?.power ?? null;
  const pct = capacityW && power != null ? (power / capacityW) * 100 : 0;
  const [pv, pu] = powerParts(power);
  const [ev, eu] = energyParts(site?.today_energy_kwh);
  const [lv, lu] = energyParts(site?.total_energy_kwh);
  const loading = !device;
  const linkUp = device?.link_state === "online";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          loading={loading}
          value={<span className="text-[15px]">{fmtDateTime(heardAt)}</span>}
          label="Last Communication"
          sub={heardAt ? `received ${fmtAgo(heardAt, now || Date.now())}${device?.last_seen && device.last_seen !== device.last_heard_at ? ` · device clock ${fmtDateTime(device.last_seen)}` : ""}` : "never heard from"}
          icon={Clock}
          color={TILE.blue}
        />
        <StatCard loading={!site} value={fmtNum(site?.internal_temperature, 1, "°C")} label="Inverter Temperature (avg)" icon={Thermometer} color={TILE.orange} />
        <StatCard loading={!site} value={site?.active_faults.length ?? 0} label="Active Faults" sub={site?.active_alarms.length ? `${site.active_alarms.length} alarm(s)` : undefined} icon={TriangleAlert} color={TILE.red} />
        <StatCard
          loading={loading}
          value={<span className="text-[15px]">{device?.link_path ?? DASH} · {linkUp ? "online" : "offline"}</span>}
          label="MQTT Link"
          sub={device?.link_state_since ? `since ${fmtDateTime(device.link_state_since)}` : undefined}
          icon={linkUp ? Wifi : WifiOff}
          color={linkUp ? TILE.green : TILE.red}
        />
        <StatCard loading={loading} value={<span className="text-[15px]">{device?.firmware_reported ?? <span className="italic text-muted">N/A</span>}</span>} label="Logger Firmware (reported)" icon={Microchip} color={TILE.purple} />
        <StatCard
          loading={!site && !units}
          value={<>{unitsOnline ?? DASH} <Unit>/ {unitsTotal ?? DASH}</Unit></>}
          label="Inverters Online"
          sub={site?.units_faulted ? `${site.units_faulted} faulted` : `offline after ${grace} min at 0 W`}
          icon={Cpu}
          color={TILE.pink}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <PowerGauge percent={pct} />
          {!capacityW && <p className="-mt-2 mb-2 text-center text-[11.5px] text-muted">Set the logger capacity in Settings to see utilisation.</p>}
          <div className="mt-2 grid grid-cols-3 gap-3">
            <MiniStat value={<>{pv} <Unit>{pu}</Unit></>} label={capacityW ? `Power of ${fmtPower(capacityW)}` : "Power"} />
            <MiniStat value={<>{ev} <Unit>{eu}</Unit></>} label="Today's Energy" />
            <MiniStat value={<>{lv} <Unit>{lu}</Unit></>} label="Lifetime Energy" />
          </div>
        </Card>
        <Card className="space-y-4 p-5">
          {device ? (
            <>
              <Field label="Serial Number">
                <CopyText text={device.serial_number} className="text-[17px] font-semibold italic text-brand-600" />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Manufacturer">{device.manufacturer?.company_name ?? DASH}</Field>
                <Field label="Model / Type">{[device.model, device.device_type].filter(Boolean).join(" · ") || DASH}</Field>
                <Field label="Location">{[device.address, device.city, device.state, device.country].filter(Boolean).join(", ") || DASH}</Field>
                <Field label="Coordinates">{device.latitude != null && device.longitude != null ? `${num(device.latitude)?.toFixed(5)}, ${num(device.longitude)?.toFixed(5)}` : DASH}</Field>
                <Field label="Installed">{device.installation_date ? fmtDate(device.installation_date) : DASH}</Field>
                <Field label="Capacity">{num(device.capacity) ? `${num(device.capacity)} kW` : ratedKw ? `${ratedKw} kW (rated)` : DASH}</Field>
                <Field label="Registered At">{fmtDateTime(device.created_at)}</Field>
                <Field label="Last Modified At">{fmtDateTime(device.updated_at)}</Field>
              </div>
            </>
          ) : (
            Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-9 w-2/3" />)
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Plant AC / DC Summary" actions={<span className="text-[12px] text-muted">{site?.last_seen ? `latest ${fmtDateTime(site.last_seen)}` : ""}</span>} />
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-lg border-t border-line bg-line sm:grid-cols-4 xl:grid-cols-8">
          {[
            ["AC power", fmtPower(site?.power)],
            ["DC power", fmtPower(site?.total_dc_power)],
            ["Reactive", fmtNum(site?.reactive_power, 0, "var")],
            ["Current", fmtNum(site?.current, 2, "A")],
            ["Voltage", fmtNum(site?.voltage, 1, "V")],
            ["Frequency", fmtNum(site?.grid_frequency, 2, "Hz")],
            ["Power factor", fmtNum(site?.power_factor, 3)],
            ["Efficiency", fmtNum(site?.efficiency, 2, "%")],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface px-4 py-3">
              <div className="text-[11.5px] text-muted">{k}</div>
              <div className="tnum mt-0.5 text-[15px] font-semibold">{site ? v : <Skeleton className="h-5 w-14" />}</div>
            </div>
          ))}
        </div>
      </Card>

      <GenerationCard device={id} title="Plant" poll={poll} />
      <EnergySummaryCard device={id} />

      {/* PCS loggers have no inverters: units_configured does not apply to them */}
      {device?.pcs_units ? (
        <p className="flex items-center gap-2 text-[12px] text-muted">
          <Router className="size-3.5" /> This logger fronts a battery PCS: live values, faults and diagnostics are on the{" "}
          <Link href={`/dataloggers/${id}/pcs`} className="font-medium text-brand-600 hover:underline">
            Battery PCS
          </Link>{" "}
          tab.
        </p>
      ) : null}
      {!device?.units_configured && !device?.pcs_units && device && (
        <p className="flex items-center gap-2 text-[12px] text-muted">
          <Router className="size-3.5" /> No inverters configured on this logger yet.
        </p>
      )}
    </div>
  );
}
