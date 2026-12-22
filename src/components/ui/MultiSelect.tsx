"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface Option {
  value: string;
  label: string;
  hint?: string;
  dot?: string;
}

/** Searchable dropdown with checkboxes. `max` limits the selection count. */
export function MultiSelect({
  options,
  value,
  onChange,
  placeholder,
  max,
  single,
  className,
  width = 220,
}: {
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  max?: number;
  single?: boolean;
  className?: string;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  useEffect(() => {
    if (open) inputRef.current?.focus();
    else setQ("");
  }, [open]);

  const filtered = useMemo(() => options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())), [options, q]);
  const selectedLabels = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  const display = !value.length ? null : single || value.length === 1 ? selectedLabels[0] : `${value.length} selected`;

  const toggle = (v: string) => {
    if (single) {
      onChange(value[0] === v ? [] : [v]);
      setOpen(false);
      return;
    }
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };

  return (
    <div
      className={clsx("relative", className)}
      ref={ref}
      style={{ width }}
      onKeyDown={(e) => {
        // Escape closes just this dropdown, not the modal around it
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          "flex h-8 w-full items-center gap-2 rounded-md border bg-surface pl-2.5 pr-2 text-left text-[12.5px] outline-none transition",
          open ? "border-brand-400 ring-2 ring-brand-100" : "border-line",
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={clsx("flex-1 truncate", !display && "text-faint")}>{display ?? placeholder}</span>
        {value.length > 0 ? (
          <span
            role="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
            className="text-faint hover:text-ink"
            aria-label="Clear selection"
          >
            <X className="size-3.5" />
          </span>
        ) : (
          <ChevronDown className="size-3.5 text-faint" />
        )}
      </button>
      {open && (
        <div className="absolute left-0 top-9 z-30 w-full min-w-[220px] overflow-hidden rounded-lg border border-line bg-surface shadow-pop">
          <div className="relative border-b border-line">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-8 w-full pl-8 pr-2 text-[12.5px] outline-none" />
          </div>
          {max && !single && <div className="border-b border-line px-3 py-1.5 text-[11px] text-muted">Select up to {max}</div>}
          <ul className="max-h-64 overflow-y-auto p-1" role="listbox">
            {filtered.length === 0 && <li className="px-3 py-3 text-center text-muted">No matches</li>}
            {filtered.map((o) => {
              const on = value.includes(o.value);
              const blocked = !on && !!max && !single && value.length >= max;
              return (
                <li key={o.value}>
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={() => toggle(o.value)}
                    className={clsx("flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left", blocked ? "opacity-40" : "hover:bg-canvas")}
                    role="option"
                    aria-selected={on}
                  >
                    <span className={clsx("grid size-4 shrink-0 place-items-center rounded border", on ? "border-brand-500 bg-brand-500 text-white" : "border-line", single && "rounded-full")}>
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    {o.dot && <span className="size-2 rounded-full" style={{ background: o.dot }} />}
                    <span className="flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="text-[11px] text-faint">{o.hint}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
