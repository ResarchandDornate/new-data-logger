"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, Eye } from "lucide-react";
import { Button, Card, CardHeader, Skeleton } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { DeviceForm } from "@/components/devices/DeviceForm";
import { apiPatch } from "@/lib/api";
import { useDevice, useDeviceId } from "../data";

export default function SettingsTab() {
  const id = useDeviceId();
  const router = useRouter();
  const { data: device, mutate } = useDevice(id);
  const [confirmHide, setConfirmHide] = useState(false);
  const [busy, setBusy] = useState(false);

  async function setHidden(is_hidden: boolean) {
    setBusy(true);
    try {
      await apiPatch(`/devices/devices/${id}/`, { is_hidden });
      toast("success", is_hidden ? "Datalogger hidden" : "Datalogger visible again", device?.name);
      setConfirmHide(false);
      if (is_hidden) router.push("/dataloggers");
      else mutate();
    } catch (e) {
      toast("error", "Could not update", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Datalogger details" />
        <div className="px-4 pb-4">{device ? <DeviceForm key={device.updated_at} device={device} onSaved={() => mutate()} /> : <Skeleton className="h-80 w-full" />}</div>
      </Card>

      <Card>
        <CardHeader title="Visibility" />
        <div className="flex flex-wrap items-center gap-4 px-4 pb-4">
          <p className="max-w-xl flex-1 text-[12.5px] text-muted">
            The backend never deletes a datalogger. Hiding it removes it from lists, dashboards and fleet totals; its history is kept and you can show it again here.
          </p>
          {device?.is_hidden ? (
            <Button variant="secondary" loading={busy} onClick={() => setHidden(false)}>
              <Eye className="size-3.5" /> Show datalogger
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setConfirmHide(true)} disabled={!device}>
              <EyeOff className="size-3.5" /> Hide datalogger
            </Button>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmHide}
        title="Hide datalogger"
        message={
          <>
            <b className="text-ink">{device?.name}</b> will disappear from lists and fleet totals. Data keeps being recorded. You can un-hide it from this page (bookmark it first).
          </>
        }
        confirmLabel="Hide"
        loading={busy}
        onConfirm={() => setHidden(true)}
        onClose={() => setConfirmHide(false)}
      />
    </div>
  );
}
