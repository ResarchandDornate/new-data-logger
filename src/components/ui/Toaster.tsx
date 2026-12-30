"use client";

import { create } from "zustand";
import clsx from "clsx";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";

export type ToastKind = "success" | "error" | "warning" | "info";
type Kind = ToastKind;
export interface ToastAction {
  label: string;
  onClick: () => void;
  /** filled button (the main action); otherwise outlined */
  primary?: boolean;
}
interface Toast {
  id: number | string;
  kind: Kind;
  title: string;
  body?: React.ReactNode;
  actions?: ToastAction[];
  /** stays until dismissed (or replaced); never trimmed by the 4-toast cap */
  sticky?: boolean;
}

const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));
let seq = 0;
const timers = new Map<number | string, ReturnType<typeof setTimeout>>();

/** Keep every sticky toast plus the newest `max` transient ones. */
function trim(list: Toast[], max = 4) {
  let transient = list.filter((t) => !t.sticky).length;
  return list.filter((t) => t.sticky || transient-- <= max);
}

export function toast(kind: Kind, title: string, body?: string) {
  const id = ++seq;
  useToasts.setState((s) => ({ toasts: trim([...s.toasts, { id, kind, title, body }]) }));
  setTimeout(() => dismiss(id), kind === "error" ? 6000 : 3500);
}

function dismiss(id: number | string) {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
  useToasts.setState((s) => (s.toasts.some((t) => t.id === id) ? { toasts: s.toasts.filter((t) => t.id !== id) } : s));
}

export interface ToastOptions {
  /** stable id: showing the same id again updates that toast in place instead of stacking a copy */
  id: string;
  kind: Kind;
  title: string;
  body?: React.ReactNode;
  actions?: ToastAction[];
  /** ms before it closes by itself; null = stays until dismissed. Default 3500. */
  duration?: number | null;
}

/** Create, or update in place, a toast with a stable id (see ToastOptions). */
export function showToast({ id, kind, title, body, actions, duration = 3500 }: ToastOptions) {
  const next: Toast = { id, kind, title, body, actions, sticky: duration === null };
  useToasts.setState((s) => {
    const i = s.toasts.findIndex((t) => t.id === id);
    if (i < 0) return { toasts: trim([...s.toasts, next]) };
    const toasts = s.toasts.slice();
    toasts[i] = next;
    return { toasts };
  });
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
  if (duration !== null) timers.set(id, setTimeout(() => dismiss(id), duration));
}

/** Close a toast by id (no-op when it is not showing). */
export function dismissToast(id: string) {
  dismiss(id);
}

const ICON = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert, info: Info };
const COLOR = { success: "text-green-600", error: "text-red-600", warning: "text-amber-500", info: "text-sky-600" };
/** left accent on sticky toasts, so the severity reads at a glance (mid shades: fine on light and dark) */
const ACCENT = { success: "border-l-green-500", error: "border-l-red-500", warning: "border-l-amber-500", info: "border-l-sky-500" };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex max-h-[calc(100%-2rem)] w-[340px] max-w-[calc(100%-2rem)] flex-col gap-2 overflow-y-auto" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICON[t.kind];
        return (
          <div
            key={t.id}
            role={t.kind === "error" || t.kind === "warning" ? "alert" : "status"}
            className={clsx("pointer-events-auto flex shrink-0 gap-3 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-pop", t.sticky && ["border-l-[3px]", ACCENT[t.kind]])}
          >
            <Icon className={clsx("mt-0.5 size-4 shrink-0", COLOR[t.kind])} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t.title}</div>
              {t.body && <div className="mt-0.5 text-[12px] text-muted">{t.body}</div>}
              {t.actions && t.actions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {t.actions.map((a) => (
                    <button
                      key={a.label}
                      type="button"
                      onClick={a.onClick}
                      className={clsx(
                        "rounded-md px-2 py-1 text-[11.5px] font-medium",
                        a.primary ? "bg-ink text-surface hover:opacity-90" : "border border-line text-muted hover:bg-chip hover:text-ink",
                      )}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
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
