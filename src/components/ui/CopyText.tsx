"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyText({ text, className }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={className ?? "break-all"}>{text}</span>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
        className="rounded p-0.5 text-muted hover:text-ink"
        aria-label={`Copy ${text}`}
      >
        {done ? <Check className="size-3.5 text-green-600" /> : <Copy className="size-3.5" />}
      </button>
    </span>
  );
}

export function MiniStat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-md border border-line border-l-[3px] border-l-brand-500 px-3 py-2">
      <div className="tnum text-[17px] font-semibold">{value}</div>
      <div className="text-[11.5px] text-muted">{label}</div>
    </div>
  );
}
