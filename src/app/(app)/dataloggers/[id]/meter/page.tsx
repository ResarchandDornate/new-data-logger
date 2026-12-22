"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Gauge, Sigma } from "lucide-react";
import { Card, CardHeader, EmptyState, ErrorBanner, Segmented, Skeleton } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/StatCard";
import { TILE } from "@/components/ui/IconTile";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { EChart } from "@/components/charts/EChart";
import { meterOption } from "@/components/charts/options";
import { qs, useApi } from "@/lib/api";
import { usePollMs } from "@/lib/realtime/hooks";
import { fmtDateTime, fmtNum, fmtPower, num, toMs } from "@/lib/format";
import type { MeterResponse, MeterRow } from "@/lib/types";
import { useDeviceId } from "../data";

type Range = "24h" | "3d" | "7d";

export default function MeterTab() {
  const id = useDeviceId();
  const poll = usePollMs();
  const [range, setRange] = useState<Range>("24h");
  const [meter, setMeter] = useState<string[]>([]);
  const { data, error, mutate, isLoading } = useApi<MeterResponse>(`/devices/devices/${id}/meter/${qs({ range, meter_id: meter[0], page_size: 5000 })}`, { refreshInterval: poll });

  // one meter at a time: results from several meters would otherwise interleave in one line
  const meterId = meter[0] ?? (data?.meters[0] ? String(data.meters[0].meter_id) : undefined);
  const latest: MeterRow | null | undefined = data?.meters.find((m) => String(m.meter_id) === meterId)?.latest;
  const p = num(latest?.power);
  const net = num(latest?.energy_net_kwh);

  const { option, peakExport, peakImport } = useMemo(() => {
    // results arrive newest first
    const rows = [...(data?.results ?? [])].filter((r) => meterId == null || String(r.meter_id) === meterId).reverse();
    const pts = rows.map((r) => [toMs(r.timestamp) ?? 0, num(r.power)] as [number, number | null]);
    let pe = 0;
    let pi = 0;
    for (const [, v] of pts) {
      if (v == null) continue;
      if (v < 0) pe = Math.max(pe, -v);
      else pi = Math.max(pi, v);
    }
    return { option: meterOption(pts, range !== "24h"), peakExport: pe, peakImport: pi };
  }, [data, range, meterId]);

  if (data && !data.meters.length)
    return (
      <Card>
        <EmptyState title="No energy meter on this logger" hint="Readings appear here once an RS485 energy meter reports through this datalogger." icon={<Gauge className="size-5" />} />
      </Card>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-semibold">Energy Meter</h2>
        <span className="text-[12px] text-muted">{latest ? `latest ${fmtDateTime(latest.timestamp)}` : ""}</span>
        <div className="ml-auto flex items-center gap-2">
          {(data?.meters.length ?? 0) > 1 && (
            <MultiSelect
              single
              options={data!.meters.map((m) => ({ value: String(m.meter_id), label: `Meter ${m.meter_id}`, hint: m.meter_serial }))}
              value={meterId ? [meterId] : []}
              onChange={(v) => v.length && setMeter(v)}
              placeholder="Meter"
              width={160}
            />
          )}
          <Segmented<Range>
            value={range}
            onChange={setRange}
            options={[
              { value: "24h", label: "24 h" },
              { value: "3d", label: "3 d" },
              { value: "7d", label: "7 d" },
            ]}
          />
        </div>
      </div>
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={isLoading && !data} value={fmtPower(p == null ? null : Math.abs(p))} label={p == null ? "Grid power" : p < 0 ? "Exporting to grid" : "Importing from grid"} icon={Gauge} color={p != null && p < 0 ? TILE.green : TILE.orange} />
        <StatCard loading={isLoading && !data} value={fmtNum(latest?.energy_import_kwh, 1, "kWh")} label="Energy imported (total)" icon={ArrowDownToLine} color={TILE.orange} />
        <StatCard loading={isLoading && !data} value={fmtNum(latest?.energy_export_kwh, 1, "kWh")} label="Energy exported (total)" icon={ArrowUpFromLine} color={TILE.green} />
        <StatCard
          loading={isLoading && !data}
          // energy_net_kwh = import − export, so a negative value means net export
          value={fmtNum(net == null ? null : Math.abs(net), 1, "kWh")}
          label={net == null ? "Net energy" : net < 0 ? "Net exported (total)" : "Net imported (total)"}
          icon={Sigma}
          color={TILE.blue}
        />
      </div>

      <Card>
        <CardHeader
          title="Grid exchange"
          actions={
            data?.results.length ? (
              <span className="tnum text-[12px] text-muted">
                Peak export <b className="text-green-700">{fmtPower(peakExport)}</b> · peak import <b className="text-orange-600">{fmtPower(peakImport)}</b>
              </span>
            ) : null
          }
        />
        {!data ? (
          <div className="px-4 pb-4"><Skeleton className="h-[280px] w-full" /></div>
        ) : !data.results.length ? (
          <div className="grid h-[300px] place-items-center text-muted">No meter readings in this window</div>
        ) : peakExport === 0 && peakImport === 0 ? (
          <div className="grid h-[300px] place-items-center text-muted">No power flow in this window</div>
        ) : (
          <EChart option={option} height={300} className="px-2 pb-2" notMerge />
        )}
      </Card>

      <Card>
        <CardHeader title="Per Phase" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead>
              <tr className="bg-thead text-[12px]">
                {["Phase", "Voltage", "Line voltage", "Current", "Active power", "Reactive", "Apparent", "PF"].map((h) => (
                  <th key={h} className="h-9 px-3 font-semibold first:pl-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(["a", "b", "c"] as const).map((ph, i) => (
                <tr key={ph} className="border-t border-line">
                  <td className="h-10 pl-4 font-medium uppercase">{ph}</td>
                  <td className="tnum px-3">{fmtNum(latest?.[`voltage_${ph}`], 1, "V")}</td>
                  <td className="tnum px-3">{fmtNum(latest?.[`voltage_${["ab", "bc", "ca"][i]}`], 1, "V")}</td>
                  <td className="tnum px-3">{fmtNum(latest?.[`current_${ph}`], 2, "A")}</td>
                  <td className="tnum px-3">{fmtPower(latest?.[`power_${ph}`] as string)}</td>
                  <td className="tnum px-3">{fmtNum(latest?.[`reactive_power_${ph}`], 0, "var")}</td>
                  <td className="tnum px-3">{fmtNum(latest?.[`apparent_power_${ph}`], 0, "VA")}</td>
                  <td className="tnum px-3">{fmtNum(latest?.[`power_factor_${ph}`], 3)}</td>
                </tr>
              ))}
              <tr className="border-t border-line bg-[#fafbfd] font-medium">
                <td className="h-10 pl-4">Total</td>
                <td className="px-3" />
                <td className="px-3" />
                <td className="px-3" />
                <td className="tnum px-3">{fmtPower(latest?.power as string)}</td>
                <td className="tnum px-3">{fmtNum(latest?.reactive_power, 0, "var")}</td>
                <td className="tnum px-3">{fmtNum(latest?.apparent_power, 0, "VA")}</td>
                <td className="tnum px-3">{fmtNum(latest?.power_factor, 3)} · {fmtNum(latest?.grid_frequency, 2, "Hz")}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
