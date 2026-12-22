"use client";

import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { Badge, Card, ErrorBanner, PageHeader, Skeleton } from "@/components/ui/primitives";
import { ROLE_TONE } from "@/components/ui/colors";
import { useApi } from "@/lib/api";
import type { Role } from "@/lib/types";

const MODULES: { key: string; label: string }[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "iam", label: "IAM" },
  { key: "zones", label: "Zones" },
  { key: "agencies", label: "Agencies" },
  { key: "inverters", label: "Inverters" },
  { key: "sites", label: "Sites" },
  { key: "units", label: "Units" },
  { key: "alerts", label: "Alerts" },
  { key: "audit", label: "Audit Logs" },
];

function level(role: Role, mod: string): "write" | "read" | "control" | null {
  if (mod === "units" && role.permissions.includes("units:control")) return "control";
  if (role.permissions.includes(`${mod}:write`)) return "write";
  if (role.permissions.includes(`${mod}:read`)) return "read";
  return null;
}

export default function RolesPage() {
  const { data: roles, error, mutate } = useApi<Role[]>("/api/roles");

  return (
    <div>
      <PageHeader title="Role Management" />
      {error && <ErrorBanner error={error} onRetry={() => mutate()} />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {(roles ?? Array.from({ length: 4 }, () => null)).map((r, i) =>
          r ? (
            <Card key={r.id} className="p-4">
              <div className="flex items-center gap-2">
                <Badge tone={ROLE_TONE[r.id]}>{r.name}</Badge>
                <Link href="/iam/users" className="ml-auto text-[12px] text-muted hover:text-brand-600">
                  {r.users} user{r.users === 1 ? "" : "s"}
                </Link>
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{r.description}</p>
            </Card>
          ) : (
            <Card key={i} className="space-y-3 p-4">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </Card>
          ),
        )}
      </div>

      <h2 className="mb-3 mt-6 text-[15px] font-semibold">Permission Matrix</h2>
      <div className="overflow-x-auto rounded-lg border border-line bg-white shadow-card">
        <table className="w-full min-w-[640px] text-left">
          <thead>
            <tr className="bg-thead">
              <th className="h-9 px-4 text-[12px] font-semibold">Module</th>
              {roles?.map((r) => (
                <th key={r.id} className="h-9 px-3 text-center text-[12px] font-semibold">
                  {r.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.key} className="border-t border-line">
                <td className="h-10 px-4 font-medium">{m.label}</td>
                {roles?.map((r) => {
                  const l = level(r, m.key);
                  return (
                    <td key={r.id} className="px-3 text-center">
                      {l === null ? (
                        <Minus className="mx-auto size-3.5 text-faint" />
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[12px]">
                          <Check className="size-3.5 text-green-600" strokeWidth={3} />
                          {l === "write" ? "Read & write" : l === "control" ? "Write & control" : "Read"}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
