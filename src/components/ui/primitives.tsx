"use client";

import clsx from "clsx";
import { forwardRef } from "react";
import { Inbox, LoaderCircle, Search, X } from "lucide-react";
import { TONE_CLASS, type Tone } from "./colors";
import { STATUS } from "@/lib/status";
import type { DeviceStatus } from "@/lib/types";

// ------------------------------------------------------------------ Badge
export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center whitespace-nowrap rounded border px-1.5 py-[1px] text-[11px] font-medium leading-[18px]", TONE_CLASS[tone], className)}>
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ Card
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx("rounded-lg border border-line bg-white shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, actions, children }: { title: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 pb-2 pt-3.5">
      <h3 className="text-[14px] font-semibold">{title}</h3>
      {children}
      <div className="ml-auto flex items-center gap-2">{actions}</div>
    </div>
  );
}

// ------------------------------------------------------------------ Button
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "soft";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 disabled:bg-brand-300",
  secondary: "border border-line bg-white text-ink hover:bg-canvas disabled:text-faint",
  ghost: "text-muted hover:bg-canvas hover:text-ink",
  danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
  soft: "bg-[#eceff5] text-ink hover:bg-[#e2e6ee]",
};

export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md"; loading?: boolean }>(
  function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        disabled={disabled || loading}
        className={clsx(
          "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:cursor-not-allowed",
          size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[12.5px]",
          BTN[variant],
          className,
        )}
        {...rest}
      >
        {loading && <LoaderCircle className="size-3.5 animate-spin" />}
        {children}
      </button>
    );
  },
);

// ------------------------------------------------------------------ Inputs
export const inputClass =
  "h-8 w-full rounded-md border border-line bg-white px-2.5 text-[12.5px] text-ink placeholder:text-faint outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100";

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={clsx("relative", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={clsx(inputClass, "pl-8 pr-7")} aria-label={placeholder} />
      {value && (
        <button type="button" onClick={() => onChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-faint hover:text-ink" aria-label="Clear search">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[] }) {
  return (
    <div className="inline-flex h-8 rounded-md border border-line bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx(
            "inline-flex items-center gap-1.5 rounded px-2.5 text-[12px] font-medium transition-colors",
            value === o.value ? "bg-[#eceff5] text-ink" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ States
export function EmptyState({ title = "No Data Available", hint, icon }: { title?: string; hint?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-red-50 text-red-500">{icon ?? <Inbox className="size-5" />}</span>
      <div className="text-[13px] font-medium">{title}</div>
      {hint && <div className="max-w-sm text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

export function ErrorBanner({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-[12.5px] text-red-700">
      <span className="flex-1">{error.message}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={clsx("block animate-pulse rounded bg-[#eceff5]", className)} />;
}

// ------------------------------------------------------------------ Page header
export function PageHeader({ title, actions, children }: { title: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <div className="min-w-0">
        <h1 className="text-[19px] font-semibold tracking-[-0.01em]">{title}</h1>
        {children}
      </div>
      <div className="ml-auto flex items-center gap-2">{actions}</div>
    </div>
  );
}

// ------------------------------------------------------------------ Status
export function StatusPill({ status }: { status: DeviceStatus }) {
  const ui = STATUS[status];
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2 py-[1px] text-[11px] font-medium", ui.pill)} title={ui.hint}>
      <span className={clsx("size-1.5 rounded-full", ui.dot, status === "live" && "live-dot")} />
      {ui.label}
    </span>
  );
}

export function StatusDot({ status, faults }: { status: DeviceStatus; faults?: number }) {
  const ui = STATUS[status];
  return (
    <span
      className={clsx("inline-block size-2.5 rounded-full", faults && status === "live" ? "bg-amber-400" : ui.dot)}
      title={faults ? `${ui.label}, ${faults} faulted inverter${faults > 1 ? "s" : ""}` : `${ui.label}: ${ui.hint}`}
    />
  );
}

// ------------------------------------------------------------------ Label / value
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className="mt-0.5 text-[13px] font-semibold">{children}</div>
    </div>
  );
}
