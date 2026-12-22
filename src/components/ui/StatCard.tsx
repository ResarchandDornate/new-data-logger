import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { IconTile } from "./IconTile";
import { Skeleton } from "./primitives";

export function StatCard({
  value,
  label,
  icon,
  color,
  href,
  sub,
  loading,
}: {
  value: React.ReactNode;
  label: React.ReactNode;
  icon: LucideIcon;
  color: string;
  href?: string;
  sub?: React.ReactNode;
  loading?: boolean;
}) {
  const body = (
    <div className="flex h-full items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3.5 shadow-card transition hover:border-line-strong">
      <div className="min-w-0 flex-1">
        <div className="tnum text-[20px] font-semibold leading-tight tracking-[-0.01em]">{loading ? <Skeleton className="h-6 w-14" /> : value}</div>
        <div className="mt-0.5 truncate text-[12px] text-muted">{label}</div>
        {sub && <div className="mt-1 text-[11.5px] text-faint">{sub}</div>}
      </div>
      <IconTile icon={icon} color={color} />
    </div>
  );
  return href ? (
    <Link href={href} className="block focus-visible:outline-2 focus-visible:outline-brand-400">
      {body}
    </Link>
  ) : (
    body
  );
}
