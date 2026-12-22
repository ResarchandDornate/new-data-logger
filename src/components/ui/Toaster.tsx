"use client";

import { create } from "zustand";
import clsx from "clsx";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

type Kind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: Kind;
  title: string;
  body?: string;
}

const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));
let seq = 0;

export function toast(kind: Kind, title: string, body?: string) {
  const id = ++seq;
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, title, body }] }));
  setTimeout(() => dismiss(id), kind === "error" ? 6000 : 3500);
}

function dismiss(id: number) {
  useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

const ICON = { success: CircleCheck, error: CircleAlert, info: Info };
const COLOR = { success: "text-green-600", error: "text-red-600", info: "text-brand-600" };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[340px] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICON[t.kind];
        return (
          <div key={t.id} className="pointer-events-auto flex gap-3 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-pop">
            <Icon className={clsx("mt-0.5 size-4 shrink-0", COLOR[t.kind])} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t.title}</div>
              {t.body && <div className="mt-0.5 text-[12px] text-muted">{t.body}</div>}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="self-start text-faint hover:text-ink" aria-label="Dismiss">
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
