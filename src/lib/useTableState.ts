"use client";

import { useEffect, useState } from "react";
import type { SortState } from "@/components/ui/DataTable";

export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** page / pageSize / sort / search state for a server-paginated table. */
export function useTableState(initialSort?: SortState, initialSize = 20, initialSearch = "") {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeRaw] = useState(initialSize);
  const [sort, setSortRaw] = useState<SortState | undefined>(initialSort);
  const [search, setSearchRaw] = useState(initialSearch);
  const q = useDebounced(search);

  // any filter change returns to page 1
  useEffect(() => setPage(1), [q]);

  return {
    page,
    setPage,
    pageSize,
    setPageSize: (n: number) => {
      setPageSizeRaw(n);
      setPage(1);
    },
    sort,
    setSort: (s: SortState) => {
      setSortRaw(s);
      setPage(1);
    },
    search,
    setSearch: setSearchRaw,
    q,
    /** DRF-style ordering param: "name" / "-name" */
    ordering: sort ? `${sort.dir === "desc" ? "-" : ""}${sort.key}` : undefined,
  };
}
