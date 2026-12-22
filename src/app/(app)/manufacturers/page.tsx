"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button, ErrorBanner, PageHeader, SearchInput, inputClass } from "@/components/ui/primitives";
import { DataTable, TableFooter, type Column } from "@/components/ui/DataTable";
import { FormField, Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { ApiError, apiPatch, apiPost, qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { DASH, fmtDateTime } from "@/lib/format";
import type { Manufacturer, Paged } from "@/lib/types";

const PAGE = 100;

export default function ManufacturersPage() {
  const t = useTableState(undefined, PAGE);
  const [editing, setEditing] = useState<Manufacturer | "new" | null>(null);
  const { data, error, isLoading, mutate } = useApi<Paged<Manufacturer>>(`/devices/manufacturers/${qs({ page: t.page, search: t.q })}`);

  const columns: Column<Manufacturer>[] = [
    {
      key: "name",
      header: "Company",
      render: (m) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={m.company_name} />
          <button type="button" onClick={() => setEditing(m)} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
            {m.company_name}
          </button>
        </span>
      ),
    },
    { key: "alias", header: "Alias", render: (m) => m.company_alias || DASH },
    { key: "country", header: "Country", render: (m) => m.country || DASH },
    { key: "gst", header: "GST Number", render: (m) => (m.gst_number ? <code className="text-[12px]">{m.gst_number}</code> : DASH) },
    { key: "contact", header: "Contact", render: (m) => [m.email, m.phone].filter(Boolean).join(" · ") || DASH },
    {
      key: "website",
      header: "Website",
      render: (m) =>
        m.website ? (
          <a href={m.website} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
            {m.website.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          DASH
        ),
    },
    { key: "updated", header: "Last Updated At", className: "whitespace-nowrap", render: (m) => fmtDateTime(m.updated_at) },
    {
      key: "actions",
      header: "",
      sticky: true,
      width: 56,
      render: (m) => (
        <button type="button" onClick={() => setEditing(m)} className="rounded p-1.5 text-muted hover:bg-canvas hover:text-ink" aria-label={`Edit ${m.company_name}`}>
          <Pencil className="size-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Manufacturers"
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New Manufacturer
          </Button>
        }
      />
      <div className="mb-3">
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by name, alias or GST…" className="w-full sm:w-[300px]" />
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(m) => String(m.id)}
        loading={isLoading}
        minWidth={1040}
        footer={data && data.count > PAGE ? <TableFooter page={t.page} pageSize={PAGE} total={data.count} onPage={t.setPage} /> : undefined}
      />

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New Manufacturer" : "Edit Manufacturer"} width={600}>
        {editing && (
          <ManufacturerForm
            key={editing === "new" ? "new" : editing.id}
            existing={editing === "new" ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              mutate();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

const KEYS = ["company_name", "company_alias", "company_address", "phone", "email", "country", "website", "gst_number"] as const;
type K = (typeof KEYS)[number];

function ManufacturerForm({ existing, onClose, onSaved }: { existing: Manufacturer | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Record<K, string>>(() => Object.fromEntries(KEYS.map((k) => [k, existing?.[k] ?? ""])) as Record<K, string>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: K) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: k === "gst_number" ? e.target.value.toUpperCase() : e.target.value });

  async function save() {
    const errs: Record<string, string> = {};
    if (!f.company_name.trim()) errs.company_name = "Company name is required";
    if (f.gst_number && f.gst_number.length !== 15) errs.gst_number = "GST number must be exactly 15 characters";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) errs.email = "Enter a valid email";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body = Object.fromEntries(KEYS.map((k) => [k, k === "gst_number" ? f[k].trim() || null : f[k].trim()]));
    setSaving(true);
    try {
      if (existing) await apiPatch(`/devices/manufacturers/${existing.id}/`, body);
      else await apiPost("/devices/manufacturers/", body);
      toast("success", existing ? "Manufacturer updated" : "Manufacturer added", f.company_name);
      onSaved();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast("error", "Could not save", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const field = (k: K, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, required = false) => (
    <FormField label={label} required={required} error={errors[k]}>
      <input className={inputClass} value={f[k]} onChange={set(k)} {...props} />
    </FormField>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field("company_name", "Company name", { autoFocus: true }, true)}
        {field("company_alias", "Alias")}
        {field("email", "Email", { type: "email" })}
        {field("phone", "Phone")}
        {field("country", "Country")}
        {field("website", "Website", { placeholder: "https://" })}
        {field("gst_number", "GST number", { maxLength: 15, placeholder: "15 characters" })}
      </div>
      {field("company_address", "Address")}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving}>
          {existing ? "Save changes" : "Add manufacturer"}
        </Button>
      </div>
    </div>
  );
}
