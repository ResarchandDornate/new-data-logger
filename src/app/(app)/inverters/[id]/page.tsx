"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge, Card, ErrorBanner, Field, PageHeader, Skeleton } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ROLE_TONE } from "@/components/ui/colors";
import { useApi } from "@/lib/api";
import type { InverterModel, ReadableParam, WritableParam } from "@/lib/types";

const Bool = ({ v }: { v: boolean }) => <Badge tone={v ? "green" : "red"}>{v ? "True" : "False"}</Badge>;

export default function InverterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: m, error, mutate } = useApi<InverterModel>(`/api/inverters/${id}`);

  const readable: Column<ReadableParam>[] = [
    { key: "key", header: "Variable Identifier", render: (p) => <span className="font-medium">{p.key}</span> },
    { key: "name", header: "Display Name", render: (p) => p.name },
    { key: "type", header: "Type", render: (p) => <Badge tone="blue">{p.type}</Badge> },
    { key: "unit", header: "Unit", render: (p) => p.unit || "–" },
    { key: "min", header: "Minimum", render: (p) => <span className="tnum">{p.min}</span> },
    { key: "max", header: "Maximum", render: (p) => <span className="tnum">{p.max}</span> },
    { key: "customer", header: "Customer Access", render: (p) => <Bool v={p.customerAccess} /> },
    { key: "agency", header: "Agency Access", render: (p) => <Bool v={p.agencyAccess} /> },
  ];

  const writable: Column<WritableParam>[] = [
    { key: "key", header: "Variable Identifier", render: (p) => <span className="font-medium">{p.key}</span> },
    { key: "name", header: "Display Name", render: (p) => p.name },
    { key: "input", header: "Input", render: (p) => <Badge tone={p.input === "enum" ? "purple" : "blue"}>{p.input === "enum" ? "ENUM" : "FLOAT"}</Badge> },
    { key: "unit", header: "Unit", render: (p) => p.unit || "–" },
    { key: "range", header: "Range", render: (p) => (p.input === "enum" ? p.options?.join(" / ") : <span className="tnum">{p.min} – {p.max}</span>) },
    { key: "address", header: "Address", render: (p) => <span className="tnum">{p.address}</span> },
    { key: "access", header: "Access Permission", render: (p) => <Roles roles={p.access} /> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={m?.name ?? <Skeleton className="h-6 w-48" />}>
        <nav className="mt-0.5 flex items-center gap-1 text-[12px] text-brand-600">
          <Link href="/inverters" className="hover:underline">
            Inverters
          </Link>
          <ChevronRight className="size-3 text-faint" />
          <span>{m?.name ?? id}</span>
        </nav>
      </PageHeader>
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <Card className="px-4 py-3">
        <div className="text-[11.5px] text-muted">Description</div>
        <div className="mt-0.5 font-medium">{m?.description ?? <Skeleton className="h-4 w-80" />}</div>
      </Card>

      <section className="rounded-lg border border-line bg-white p-3 shadow-card">
        <div className="mb-3 flex items-center gap-2 px-1">
          <span className="rounded-md bg-[#eef0f6] px-2.5 py-1 text-[12.5px] font-medium">Readable Parameters</span>
          <span className="rounded bg-brand-500 px-1.5 text-[11.5px] font-semibold text-white">{m?.readable.length ?? "–"}</span>
        </div>
        <DataTable
          columns={readable}
          rows={m?.readable}
          rowKey={(p) => p.key}
          loading={!m}
          minWidth={900}
          renderExpanded={(p) => (
            <div className="grid grid-cols-2 gap-x-8 gap-y-4 md:grid-cols-5">
              <Field label="Address">{p.address}</Field>
              <Field label="Decimals">{p.decimals}</Field>
              <Field label="Scale">{p.scale}</Field>
              <Field label="Endian Type">{p.endian}</Field>
              <Field label="Data Type">{p.dataType}</Field>
              <Field label="Display Name">{p.name}</Field>
              <div className="md:col-span-4">
                <Field label="Description">{p.description}</Field>
              </div>
              <div className="col-span-2 md:col-span-5">
                <div className="mb-1 text-[11.5px] text-muted">Access Permission</div>
                <Roles roles={p.access} />
              </div>
            </div>
          )}
        />
      </section>

      <section className="rounded-lg border border-line bg-white p-3 shadow-card">
        <div className="mb-3 flex items-center gap-2 px-1">
          <span className="rounded-md bg-[#eef0f6] px-2.5 py-1 text-[12.5px] font-medium">Writable Parameters</span>
          <span className="rounded bg-brand-500 px-1.5 text-[11.5px] font-semibold text-white">{m?.writable.length ?? "–"}</span>
        </div>
        <DataTable columns={writable} rows={m?.writable} rowKey={(p) => p.key} loading={!m} minWidth={900} />
      </section>
    </div>
  );
}

function Roles({ roles }: { roles: string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {roles.map((r) => (
        <Badge key={r} tone={ROLE_TONE[r.toLowerCase()]}>
          {r}
        </Badge>
      ))}
    </span>
  );
}
