"use client";

import { useState } from "react";
import { Button, inputClass } from "@/components/ui/primitives";
import { FormField } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { ApiError, apiPatch, apiPost, useApi } from "@/lib/api";
import type { Device, Manufacturer, Paged } from "@/lib/types";

const FIELDS = ["name", "serial_number", "device_type", "model", "description", "firmware_version", "capacity", "installation_date", "address", "city", "state", "country", "latitude", "longitude"] as const;
type F = (typeof FIELDS)[number];

/** Create (POST devices/) or edit (PATCH devices/{id}/) a datalogger. Shows DRF field errors inline. */
export function DeviceForm({ device, onSaved, onCancel }: { device?: Device; onSaved: (d: Device) => void; onCancel?: () => void }) {
  const { data: mfs } = useApi<Paged<Manufacturer>>("/devices/manufacturers/?page_size=100");
  const [f, setF] = useState<Record<F, string>>(() => Object.fromEntries(FIELDS.map((k) => [k, device?.[k] == null ? "" : String(device[k])])) as Record<F, string>);
  const [mf, setMf] = useState(device?.manufacturer?.id ? String(device.manufacturer.id) : "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: F) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = "Name is required";
    if (!f.serial_number.trim()) errs.serial_number = "Serial number is required";
    if (f.capacity && !(Number(f.capacity) >= 0)) errs.capacity = "Must be 0 or more";
    if (f.latitude && !(Math.abs(Number(f.latitude)) <= 90)) errs.latitude = "Between -90 and 90";
    if (f.longitude && !(Math.abs(Number(f.longitude)) <= 180)) errs.longitude = "Between -180 and 180";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    // send only what changed when editing; blank -> null
    const body: Record<string, unknown> = {};
    for (const k of FIELDS) {
      const v = f[k].trim();
      const before = device?.[k] == null ? "" : String(device[k]);
      if (device && v === before) continue;
      body[k] = v === "" ? null : k === "capacity" || k === "latitude" || k === "longitude" ? Number(v) : v;
    }
    if (!device || String(device.manufacturer?.id ?? "") !== mf) body.manufacturer_id = mf ? Number(mf) : null;
    if (device && !Object.keys(body).length) return onCancel?.();

    setSaving(true);
    try {
      const saved = device ? await apiPatch<Device>(`/devices/devices/${device.id}/`, body) : await apiPost<Device>("/devices/devices/", body);
      toast("success", device ? "Datalogger updated" : "Datalogger added", saved.name);
      onSaved(saved);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length) setErrors(e.fields);
      toast("error", "Could not save", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const input = (k: F, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input className={inputClass} value={f[k]} onChange={set(k)} {...props} />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label="Name" required error={errors.name}>{input("name", { autoFocus: !device })}</FormField>
        <FormField label="Serial number" required error={errors.serial_number}>{input("serial_number", { placeholder: "KB-XXXX-0001" })}</FormField>
        <FormField label="Manufacturer" error={errors.manufacturer_id}>
          <select className={inputClass} value={mf} onChange={(e) => setMf(e.target.value)}>
            <option value="">—</option>
            {mfs?.results.map((m) => (
              <option key={m.id} value={m.id}>
                {m.company_name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Capacity (kW)" error={errors.capacity}>{input("capacity", { type: "number", min: 0, step: "0.01" })}</FormField>
        <FormField label="Device type" error={errors.device_type}>{input("device_type", { placeholder: "other" })}</FormField>
        <FormField label="Model" error={errors.model}>{input("model")}</FormField>
        <FormField label="Installation date" error={errors.installation_date}>{input("installation_date", { type: "date" })}</FormField>
        <FormField label="Firmware version (declared)" error={errors.firmware_version}>{input("firmware_version")}</FormField>
      </div>
      <FormField label="Address" error={errors.address}>{input("address")}</FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FormField label="City" error={errors.city}>{input("city")}</FormField>
        <FormField label="State" error={errors.state}>{input("state")}</FormField>
        <FormField label="Country" error={errors.country}>{input("country")}</FormField>
        <FormField label="Latitude" error={errors.latitude}>{input("latitude", { type: "number", step: "any" })}</FormField>
        <FormField label="Longitude" error={errors.longitude}>{input("longitude", { type: "number", step: "any" })}</FormField>
      </div>
      <FormField label="Description" error={errors.description}>
        <textarea className={`${inputClass} h-16 py-1.5`} value={f.description} onChange={set("description")} />
      </FormField>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button onClick={save} loading={saving}>
          {device ? "Save changes" : "Add datalogger"}
        </Button>
      </div>
    </div>
  );
}
