"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, ArrowDown, ArrowUp, Columns3, Check } from "lucide-react";
import { EmptyState, Skeleton } from "./primitives";

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render: (row: T) => React.ReactNode;
  sortKey?: string;
  className?: string;
  headerClassName?: string;
  width?: string | number;
  /** can be hidden from the "View" menu */
  hideable?: boolean;
  /** pinned to the right edge (actions column) */
  sticky?: boolean;
}

export interface SortState {
  key: string;
  dir: "asc" | "desc";
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  sort,
  onSort,
  hidden,
  renderExpanded,
  rowClassName,
  empty,
  footer,
  minWidth = 760,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  hidden?: Set<string>;
  renderExpanded?: (row: T) => React.ReactNode;
  rowClassName?: (row: T) => string | undefined;
  empty?: React.ReactNode;
  footer?: React.ReactNode;
  minWidth?: number;
}) {
  const cols = columns.filter((c) => !hidden?.has(c.key));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (k: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const span = cols.length + (renderExpanded ? 1 : 0);

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-white shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left" style={{ minWidth }}>
          <thead>
            <tr className="bg-thead">
              {renderExpanded && <th className="w-8" />}
              {cols.map((c) => {
                const active = sort && c.sortKey && sort.key === c.sortKey;
                return (
                  <th
                    key={c.key}
                    style={{ width: c.width }}
                    className={clsx(
                      "h-9 whitespace-nowrap px-3 text-[12px] font-semibold text-ink first:pl-4",
                      c.sticky && "sticky right-0 bg-thead",
                      c.headerClassName,
                    )}
                    aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                  >
                    {c.sortKey && onSort ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-brand-600"
                        onClick={() => onSort({ key: c.sortKey!, dir: active && sort!.dir === "desc" ? "asc" : "desc" })}
                      >
                        {c.header}
                        {active ? (
                          sort!.dir === "asc" ? (
                            <ArrowUp className="size-3 text-brand-600" />
                          ) : (
                            <ArrowDown className="size-3 text-brand-600" />
                          )
                        ) : (
                          <ChevronsUpDown className="size-3 text-faint" />
                        )}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading && !rows?.length
              ? Array.from({ length: 8 }, (_, i) => (
                  <tr key={i} className="border-t border-line">
                    {renderExpanded && <td />}
                    {cols.map((c) => (
                      <td key={c.key} className="h-[46px] px-3 first:pl-4">
                        <Skeleton className="h-3.5 w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => {
                  const k = rowKey(row);
                  const open = expanded.has(k);
                  return (
                    <Fragment key={k}>
                      <tr className={clsx("group border-t border-line transition-colors hover:bg-[#fafbfd]", open && "bg-[#f7f9fc]", rowClassName?.(row))}>
                        {renderExpanded && (
                          <td className="pl-3">
                            <button type="button" onClick={() => toggle(k)} className="rounded p-1 text-muted hover:bg-canvas" aria-expanded={open} aria-label="Toggle details">
                              <ChevronDown className={clsx("size-4 transition-transform", !open && "-rotate-90")} />
                            </button>
                          </td>
                        )}
                        {cols.map((c) => (
                          <td
                            key={c.key}
                            className={clsx(
                              "h-[46px] px-3 text-[12.5px] first:pl-4",
                              c.sticky && "sticky right-0 border-l border-line bg-white group-hover:bg-[#fafbfd]",
                              c.className,
                            )}
                          >
                            {c.render(row)}
                          </td>
                        ))}
                      </tr>
                      {open && renderExpanded && (
                        <tr className="bg-[#f3f8f7]">
                          <td colSpan={span} className="border-t border-line px-4 py-4">
                            {renderExpanded(row)}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
          </tbody>
        </table>
        {!loading && rows && rows.length === 0 && (empty ?? <EmptyState />)}
      </div>
      {footer}
    </div>
  );
}

// ------------------------------------------------------------------ pagination footer
export function TableFooter({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  sizes = [20, 50, 100],
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  /** omit when the server fixes the page size */
  onPageSize?: (n: number) => void;
  sizes?: number[];
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-2.5 text-[12px] text-muted">
      {onPageSize ? (
      <label className="flex items-center gap-2">
        Show
        <select
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
          className="h-7 rounded-full border border-line bg-white px-2 text-[12px] text-ink outline-none focus:border-brand-400"
        >
          {sizes.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        entries
      </label>
      ) : (
        <span>{pageSize} per page</span>
      )}
      <div className="mx-auto flex items-center gap-1">
        <PageBtn disabled={page <= 1} onClick={() => onPage(page - 1)} label="Previous page">
          <ChevronLeft className="size-3.5" />
        </PageBtn>
        {pageList(page, pages).map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className="px-1">
              …
            </span>
          ) : (
            <PageBtn key={p} active={p === page} onClick={() => onPage(p)} label={`Page ${p}`}>
              {p}
            </PageBtn>
          ),
        )}
        <PageBtn disabled={page >= pages} onClick={() => onPage(page + 1)} label="Next page">
          <ChevronRight className="size-3.5" />
        </PageBtn>
      </div>
      <span className="tnum">
        {from} - {to} of {total.toLocaleString("en-IN")} entries
      </span>
    </div>
  );
}

function pageList(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pages - 1, page + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < pages - 1) out.push("…");
  out.push(pages);
  return out;
}

function PageBtn({ children, active, disabled, onClick, label }: { children: React.ReactNode; active?: boolean; disabled?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "grid h-7 min-w-7 place-items-center rounded-md px-1.5 text-[12px] font-medium transition-colors",
        active ? "bg-brand-500 text-white" : "bg-[#eef0f5] text-ink hover:bg-[#e3e6ee]",
        disabled && "cursor-not-allowed opacity-40",
      )}
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ column chooser ("View")
export function useHiddenColumns(storageKey: string, defaults: string[] = []) {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(defaults));
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`cols:${storageKey}`);
      if (raw) setHidden(new Set(JSON.parse(raw)));
    } catch {}
  }, [storageKey]);
  const toggle = (k: string) =>
    setHidden((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      localStorage.setItem(`cols:${storageKey}`, JSON.stringify([...n]));
      return n;
    });
  return [hidden, toggle] as const;
}

export function ColumnChooser<T>({ columns, hidden, onToggle }: { columns: Column<T>[]; hidden: Set<string>; onToggle: (k: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-[12px] font-medium hover:bg-canvas"
      >
        <Columns3 className="size-3.5" /> View
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-20 w-52 rounded-lg border border-line bg-white p-1 shadow-pop">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Columns</div>
          {columns
            .filter((c) => c.hideable !== false && typeof c.header === "string")
            .map((c) => {
              const on = !hidden.has(c.key);
              return (
                <button key={c.key} type="button" onClick={() => onToggle(c.key)} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-canvas">
                  <span className={clsx("grid size-4 place-items-center rounded border", on ? "border-brand-500 bg-brand-500 text-white" : "border-line")}>
                    {on && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  {c.header}
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
