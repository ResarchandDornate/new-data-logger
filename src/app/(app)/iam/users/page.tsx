"use client";

import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, ErrorBanner, PageHeader, SearchInput } from "@/components/ui/primitives";
import { DataTable, TableFooter, type Column } from "@/components/ui/DataTable";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { qs, useApi, type Envelope } from "@/lib/api";
import { DASH } from "@/lib/format";
import type { AppUser } from "@/lib/types";

const ROLE_TONE: Record<string, "blue" | "pink" | "green" | "purple" | "gray"> = { admin: "blue", manager: "pink", service: "green", viewer: "purple" };
const ROLES = ["Admin", "Manager", "Service", "Viewer"];

const displayName = (u: AppUser) => u.name || [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email.split("@")[0];

/** auth/fetch-user/ is read-only: account creation happens through sign-up + OTP. */
export default function UsersPage() {
  const [role, setRole] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const { data, error, isLoading, mutate } = useApi<Envelope<AppUser[]> | AppUser[]>(`/auth/fetch-user/${qs({ role: role[0] })}`);

  const users = useMemo(() => {
    const list = Array.isArray(data) ? data : (data?.data ?? []);
    const s = q.trim().toLowerCase();
    return s ? list.filter((u) => [displayName(u), u.email, u.department].some((v) => String(v ?? "").toLowerCase().includes(s))) : list;
  }, [data, q]);

  const columns: Column<AppUser>[] = [
    {
      key: "name",
      header: "Name",
      render: (u) => (
        <span className="flex items-center gap-2.5 whitespace-nowrap">
          <Avatar name={displayName(u)} />
          <span className="font-medium">{displayName(u)}</span>
        </span>
      ),
    },
    { key: "email", header: "Email", render: (u) => u.email },
    { key: "role", header: "Roles", render: (u) => (u.role ? <Badge tone={ROLE_TONE[u.role.toLowerCase()] ?? "gray"}>{u.role}</Badge> : <Badge>No Role</Badge>) },
    { key: "department", header: "Department", render: (u) => u.department || DASH },
    { key: "contact", header: "Contact", render: (u) => u.contact_number || DASH },
    {
      key: "flags",
      header: "Access",
      render: (u) => (
        <span className="flex gap-1">
          {u.is_staff && <Badge tone="brand">Staff</Badge>}
          {u.is_verified === false && <Badge tone="amber">Unverified</Badge>}
          {!u.is_staff && u.is_verified !== false && <span className="text-faint">{DASH}</span>}
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Users List" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Search by User Name, and Email…"
          className="w-full sm:w-[280px]"
        />
        <MultiSelect
          single
          options={ROLES.map((r) => ({ value: r, label: r }))}
          value={role}
          onChange={(v) => {
            setRole(v);
            setPage(1);
          }}
          placeholder="Search and Filter by Role…"
          width={210}
        />
      </div>
      {error && <div className="mb-3"><ErrorBanner error={error} onRetry={() => mutate()} /></div>}
      <DataTable
        columns={columns}
        rows={users.slice((page - 1) * size, page * size)}
        rowKey={(u) => String(u.id)}
        loading={isLoading}
        footer={users.length ? <TableFooter page={page} pageSize={size} total={users.length} onPage={setPage} onPageSize={(n) => { setSize(n); setPage(1); }} /> : undefined}
      />
      <p className="mt-3 text-[12px] text-faint">New Viewer accounts self-register with sign-up and an email code. Role changes are made on the backend.</p>
    </div>
  );
}
