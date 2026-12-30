"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { BatteryCharging, Building2, ChevronDown, ChevronRight, HardDriveDownload, LayoutGrid, Router, Settings, ShieldCheck, Siren } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useAuth } from "@/lib/auth";

type Item = { href: string; label: string; icon: typeof LayoutGrid; staff?: boolean };
type Group = { label: string; icon: typeof LayoutGrid; base: string; children: { href: string; label: string }[] };

const NAV: (Item | Group)[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { label: "IAM", icon: ShieldCheck, base: "/iam", children: [{ href: "/iam/users", label: "User Management" }] },
  { href: "/dataloggers", label: "Dataloggers", icon: Router },
  { href: "/pcs", label: "PCS", icon: BatteryCharging },
  { href: "/manufacturers", label: "Manufacturers", icon: Building2 },
  { href: "/alerts", label: "Alerts", icon: Siren },
  { href: "/firmware", label: "Firmware OTA", icon: HardDriveDownload, staff: true },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuth((s) => s.user);
  const [iamOpen, setIamOpen] = useState(pathname.startsWith("/iam"));
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[68px] items-center px-5">
        <Link href="/dashboard" aria-label="Ornate Solar home">
          <Image src="/ornate-logo.png" alt="Ornate Solar" width={140} height={51} priority className="h-9 w-auto" />
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {NAV.map((item) => {
          if ("children" in item) {
            const active = pathname.startsWith(item.base);
            return (
              <div key={item.label}>
                <button
                  type="button"
                  onClick={() => setIamOpen((v) => !v)}
                  className={clsx("flex w-full items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition-colors", active ? "text-brand-600" : "text-ink hover:bg-canvas")}
                  aria-expanded={iamOpen}
                >
                  <item.icon className="size-4" strokeWidth={2.2} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {iamOpen ? <ChevronDown className="size-4 text-faint" /> : <ChevronRight className="size-4 text-faint" />}
                </button>
                {iamOpen && (
                  <div className="mb-1 mt-0.5 space-y-0.5">
                    {item.children.map((c) => {
                      const on = isActive(c.href);
                      return (
                        <Link key={c.href} href={c.href} className={clsx("flex items-center gap-3 rounded-md py-1.5 pl-[42px] pr-3 text-[12.5px] transition-colors", on ? "font-medium text-brand-600" : "text-ink/80 hover:bg-canvas")}>
                          <span className={clsx("size-1.5 rounded-full border", on ? "border-brand-500 bg-brand-500" : "border-faint")} />
                          {c.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }
          if (item.staff && !user?.is_staff) return null;
          const on = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx("flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition-colors", on ? "bg-brand-50 text-brand-600" : "text-ink hover:bg-canvas")}
            >
              <item.icon className="size-4" strokeWidth={2.2} />
              {item.label}
              {item.staff && <span className="ml-auto rounded bg-chip px-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">Staff</span>}
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="flex items-center gap-3 border-t border-line px-4 py-3">
          <Avatar name={user.name || user.email} tone="soft" size="md" />
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold">{user.name || user.email.split("@")[0]}</div>
            <div className="truncate text-[11px] text-muted">{user.email}</div>
          </div>
        </div>
      )}
    </div>
  );
}
