"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Button, ErrorBanner, PageHeader, SearchInput, inputClass } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { ConfirmDialog, FormField, Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { apiDelete, apiPost, apiPut, qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { fmtDateTime } from "@/lib/format";
import type { Agency, Paged } from "@/lib/types";

const STATES = [
  "Andhra Pradesh", "Bihar", "Delhi", "Goa", "Gujarat", "Haryana", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "West Bengal",
];

export default function AgenciesPage() {
  const t = useTableState({ key: "createdAt", dir: "desc" });
  const [hidden, toggleCol] = useHiddenColumns("agencies");
  const [editing, setEditing] = useState<Agency | "new" | null>(null);
  const [deleting, setDeleting] = useState<Agency | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, error, isLoading, mutate } = useApi<Paged<Agency>>(`/api/agencies${qs(t.query)}`);

  const columns: Column<Agency>[] = [
    {
      key: "name",
      header: "Agency",
      sortKey: "name",
      hideable: false,
      render: (a) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={a.name} />
          <Link href={`/units?agency=${a.id}`} className="font-medium text-brand-600 hover:underline">
            {a.name}
          </Link>
        </span>
      ),
    },
    { key: "type", header: "Type", render: (a) => <Badge tone={a.type === "EPC" ? "sky" : "purple"}>{a.type}</Badge> },
    { key: "city", header: "City", sortKey: "city", render: (a) => a.city },
    { key: "state", header: "State", sortKey: "state", render: (a) => a.state },
    { key: "units", header: "Units", sortKey: "units", render: (a) => <span className="tnum">{a.units?.toLocaleString("en-IN")}</span> },
    { key: "createdAt", header: "Created At", sortKey: "createdAt", render: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.createdAt)}</span> },
    { key: "updatedAt", header: "Last Updated At", sortKey: "updatedAt", render: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.updatedAt)}</span> },
    {
      key: "actions",
      header: "",
      sticky: true,
      hideable: false,
      width: 84,
      render: (a) => (
        <span className="flex items-center justify-center gap-1">
          <button type="button" onClick={() => setEditing(a)} className="rounded p-1.5 text-muted hover:bg-canvas hover:text-ink" aria-label={`Edit ${a.name}`}>
            <Pencil className="size-3.5" />
          </button>
          <button type="button" onClick={() => setDeleting(a)} className="rounded p-1.5 text-red-500 hover:bg-red-50" aria-label={`Delete ${a.name}`}>
            <Trash2 className="size-3.5" />
          </button>
        </span>
      ),
    },
  ];

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiDelete(`/api/agencies/${deleting.id}`);
      toast("success", "Agency deleted", deleting.name);
      setDeleting(null);
      mutate();
    } catch (e) {
      toast("error", "Could not delete agency", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Agencies List"
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New Agency
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by Agency Name…" className="w-full sm:w-[300px]" />
        <div className="ml-auto">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(a) => a.id}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        minWidth={980}
        footer={<TableFooter page={t.page} pageSize={t.pageSize} total={data?.total ?? 0} onPage={t.setPage} onPageSize={t.setPageSize} />}
      />

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New Agency" : "Edit Agency"}>
        {editing && (
          <AgencyForm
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
      <ConfirmDialog
        open={!!deleting}
        title="Delete agency"
        message={
          <>
            Delete <b className="text-ink">{deleting?.name}</b>? Agencies that still have units assigned cannot be deleted.
          </>
        }
        loading={busy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function AgencyForm({ existing, onClose, onSaved }: { existing: Agency | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: existing?.name ?? "",
    type: existing?.type ?? "Distributor",
    city: existing?.city ?? "",
    state: existing?.state ?? "Gujarat",
    contactName: existing?.contactName ?? "",
    phone: existing?.phone ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = "Agency name is required";
    if (!f.city.trim()) errs.city = "City is required";
    if (f.phone && !/^[+\d\s-]{8,16}$/.test(f.phone)) errs.phone = "Enter a valid phone number";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      if (existing) await apiPut(`/api/agencies/${existing.id}`, f);
      else await apiPost("/api/agencies", f);
      toast("success", existing ? "Agency updated" : "Agency created", f.name);
      onSaved();
    } catch (e) {
      toast("error", "Could not save agency", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <FormField label="Agency name" required error={errors.name}>
        <input className={inputClass} value={f.name} onChange={set("name")} autoFocus />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Type">
          <select className={inputClass} value={f.type} onChange={set("type")}>
            <option>Distributor</option>
            <option>EPC</option>
          </select>
        </FormField>
        <FormField label="State" required>
          <select className={inputClass} value={f.state} onChange={set("state")}>
            {STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField label="City" required error={errors.city}>
        <input className={inputClass} value={f.city} onChange={set("city")} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Contact person">
          <input className={inputClass} value={f.contactName} onChange={set("contactName")} />
        </FormField>
        <FormField label="Phone" error={errors.phone}>
          <input className={inputClass} value={f.phone} onChange={set("phone")} placeholder="+91 98xxxxxxxx" />
        </FormField>
      </div>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving}>
          {existing ? "Save changes" : "Create agency"}
        </Button>
      </div>
    </div>
  );
}
