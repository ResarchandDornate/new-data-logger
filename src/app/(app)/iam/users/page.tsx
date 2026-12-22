"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Button, ErrorBanner, PageHeader, SearchInput, inputClass } from "@/components/ui/primitives";
import { ColumnChooser, DataTable, TableFooter, useHiddenColumns, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { ConfirmDialog, FormField, Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toaster";
import { ROLE_NAME, ROLE_TONE, ZONE_NAME, ZONE_TONE } from "@/components/ui/colors";
import { apiDelete, apiPost, apiPut, qs, useApi } from "@/lib/api";
import { useTableState } from "@/lib/useTableState";
import { fmtDate } from "@/lib/format";
import { CURRENT_USER } from "@/lib/session";
import type { Paged, User } from "@/lib/types";

const ROLE_OPTIONS = Object.entries(ROLE_NAME).map(([value, label]) => ({ value, label }));
const ZONE_OPTIONS = Object.entries(ZONE_NAME).map(([value, label]) => ({ value, label }));

export default function UsersPage() {
  const t = useTableState({ key: "createdAt", dir: "desc" });
  const [roles, setRoles] = useState<string[]>([]);
  const [zones, setZones] = useState<string[]>([]);
  const [hidden, toggleCol] = useHiddenColumns("users");
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, error, isLoading, mutate } = useApi<Paged<User>>(`/api/users${qs({ ...t.query, roles, zones })}`);

  const columns: Column<User>[] = [
    {
      key: "name",
      header: "Name",
      sortKey: "name",
      hideable: false,
      render: (u) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={u.name} />
          <button type="button" onClick={() => setEditing(u)} className="font-medium text-brand-600 hover:underline">
            {u.name}
          </button>
          {u.status === "invited" && <Badge tone="amber">Invited</Badge>}
        </span>
      ),
    },
    { key: "email", header: "Email", sortKey: "email", render: (u) => <span className="text-ink/90">{u.email}</span> },
    {
      key: "roles",
      header: "Roles",
      render: (u) => (
        <span className="flex flex-wrap gap-1">
          {u.roles.length ? u.roles.map((r) => <Badge key={r} tone={ROLE_TONE[r]}>{ROLE_NAME[r]}</Badge>) : <Badge>No Role</Badge>}
        </span>
      ),
    },
    {
      key: "zones",
      header: "Zones",
      width: 210,
      render: (u) => (
        <span className="flex max-w-[200px] flex-wrap gap-1 py-1.5">
          {u.zones.length ? u.zones.map((z) => <Badge key={z} tone={ZONE_TONE[z]}>{ZONE_NAME[z]}</Badge>) : <Badge>No Zone</Badge>}
        </span>
      ),
    },
    { key: "createdAt", header: "Created At", sortKey: "createdAt", render: (u) => <span className="whitespace-nowrap">{fmtDate(u.createdAt)}</span> },
    {
      key: "actions",
      header: "",
      sticky: true,
      hideable: false,
      width: 84,
      render: (u) => (
        <span className="flex items-center justify-center gap-1">
          <button type="button" onClick={() => setEditing(u)} className="rounded p-1.5 text-muted hover:bg-canvas hover:text-ink" aria-label={`Edit ${u.name}`}>
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={u.id === CURRENT_USER.id}
            onClick={() => setDeleting(u)}
            className="rounded p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-30"
            aria-label={`Delete ${u.name}`}
          >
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
      await apiDelete(`/api/users/${deleting.id}`);
      toast("success", "User deleted", deleting.name);
      setDeleting(null);
      mutate();
    } catch (e) {
      toast("error", "Could not delete user", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Users List"
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New User
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search by User Name, and Email…" className="w-full sm:w-[260px]" />
        <MultiSelect options={ROLE_OPTIONS} value={roles} onChange={(v) => { setRoles(v); t.setPage(1); }} placeholder="Search and Filter by Role…" width={200} />
        <MultiSelect options={ZONE_OPTIONS} value={zones} onChange={(v) => { setZones(v); t.setPage(1); }} placeholder="Search and Filter by Zone…" width={200} />
        <div className="ml-auto">
          <ColumnChooser columns={columns} hidden={hidden} onToggle={toggleCol} />
        </div>
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(u) => u.id}
        loading={isLoading}
        sort={t.sort}
        onSort={t.setSort}
        hidden={hidden}
        footer={<TableFooter page={t.page} pageSize={t.pageSize} total={data?.total ?? 0} onPage={t.setPage} onPageSize={t.setPageSize} />}
      />

      <UserForm
        user={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          mutate();
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Delete user"
        message={
          <>
            <b className="text-ink">{deleting?.name}</b> will lose access to the monitoring portal immediately. This cannot be undone.
          </>
        }
        loading={busy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function UserForm({ user, onClose, onSaved }: { user: User | "new" | null; onClose: () => void; onSaved: () => void }) {
  const isNew = user === "new";
  const existing = user && user !== "new" ? user : null;
  const key = isNew ? "new" : existing?.id;
  return (
    <Modal open={!!user} onClose={onClose} title={isNew ? "New User" : "Edit User"}>
      {user && <UserFormBody key={key} existing={existing} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function UserFormBody({ existing, onClose, onSaved }: { existing: User | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [roles, setRoles] = useState<string[]>(existing?.roles ?? ["viewer"]);
  const [zones, setZones] = useState<string[]>(existing?.zones ?? []);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save() {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is required";
    if (!/^\S+@\S+\.\S+$/.test(email)) errs.email = "Enter a valid email address";
    if (!roles.length) errs.roles = "Pick at least one role";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const body = { name: name.trim(), email: email.trim(), roles, zones };
      if (existing) await apiPut(`/api/users/${existing.id}`, body);
      else await apiPost("/api/users", body);
      toast("success", existing ? "User updated" : "User invited", existing ? name : `An invite was sent to ${email}`);
      onSaved();
    } catch (e) {
      toast("error", "Could not save user", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <FormField label="Full name" required error={errors.name}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </FormField>
      <FormField label="Email" required error={errors.email}>
        <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </FormField>
      <FormField label="Roles" required error={errors.roles}>
        <MultiSelect options={ROLE_OPTIONS} value={roles} onChange={setRoles} placeholder="Select roles" width={480} className="!w-full" />
      </FormField>
      <FormField label="Zones">
        <MultiSelect options={ZONE_OPTIONS} value={zones} onChange={setZones} placeholder="Select zones" width={480} className="!w-full" />
      </FormField>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving}>
          {existing ? "Save changes" : "Create user"}
        </Button>
      </div>
    </div>
  );
}
