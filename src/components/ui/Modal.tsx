"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "./primitives";

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = 520,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-[#0f172a]/35" onClick={onClose} />
      <div role="dialog" aria-modal="true" className="relative w-full overflow-hidden rounded-xl bg-surface shadow-pop" style={{ maxWidth: width, maxHeight: "calc(90vh / var(--zoom, 1))" }}>
        <div className="flex items-center border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded-md p-1 text-muted hover:bg-canvas" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4" style={{ maxHeight: "calc(65vh / var(--zoom, 1))" }}>
          {children}
        </div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-subtle px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width={420}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[13px] leading-relaxed text-muted">{message}</p>
    </Modal>
  );
}

/**
 * Labelled form row. Wraps a single native input in a <label> (click-to-focus).
 * Pass `group` for composite controls (dropdowns, button groups, checkboxes):
 * a <label> forwards every click inside it to its first control, which would
 * toggle a dropdown shut or fire the wrong button.
 */
export function FormField({ label, children, error, required, group }: { label: string; children: React.ReactNode; error?: string; required?: boolean; group?: boolean }) {
  const head = (
    <span className="mb-1 block text-[12px] font-medium">
      {label}
      {required && <span className="text-red-500"> *</span>}
    </span>
  );
  const err = error && <span className="mt-1 block text-[11.5px] text-red-600">{error}</span>;
  if (group)
    return (
      <div className="block" role="group" aria-label={label}>
        {head}
        {children}
        {err}
      </div>
    );
  return (
    <label className="block">
      {head}
      {children}
      {err}
    </label>
  );
}
