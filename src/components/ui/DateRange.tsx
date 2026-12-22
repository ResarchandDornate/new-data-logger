"use client";

import { Calendar } from "lucide-react";
import { toDateInput } from "@/lib/format";

/** Two native date inputs in one field: "25/10/2026 to 26/10/2026". Values are yyyy-mm-dd. */
export function DateRange({ from, to, onChange, max = toDateInput(Date.now()) }: { from: string; to: string; onChange: (from: string, to: string) => void; max?: string }) {
  return (
    <div className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100">
      <Calendar className="size-3.5 shrink-0 text-faint" />
      <input
        type="date"
        value={from}
        max={to || max}
        onChange={(e) => onChange(e.target.value, to && e.target.value > to ? e.target.value : to)}
        className="w-[112px] bg-transparent outline-none"
        aria-label="From date"
      />
      <span className="text-muted">to</span>
      <input type="date" value={to} min={from} max={max} onChange={(e) => onChange(from, e.target.value)} className="w-[112px] bg-transparent outline-none" aria-label="To date" />
    </div>
  );
}

export function DateInput({ value, onChange, max = toDateInput(Date.now()) }: { value: string; onChange: (v: string) => void; max?: string }) {
  return (
    <div className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100">
      <Calendar className="size-3.5 shrink-0 text-faint" />
      <input type="date" value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} className="w-[118px] bg-transparent outline-none" aria-label="Date" />
    </div>
  );
}
