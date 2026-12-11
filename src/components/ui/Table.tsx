"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TableColumn<T> {
  key: string;
  header: React.ReactNode;
  render?: (value: unknown, row: T, index: number) => React.ReactNode;
  sortable?: boolean;
  width?: string;
}

export interface TableProps<T extends object> {
  data: T[];
  columns: TableColumn<T>[];
  emptyMessage?: string;
  onRowClick?: (row: T, index: number) => void;
  className?: string;
  pageSize?: number;
  pageSizeOptions?: number[];
}

export function Table<T extends object>({
  data,
  columns,
  emptyMessage = "No records found",
  onRowClick,
  className,
  pageSize = 10,
  pageSizeOptions = [10, 25, 50, 100],
}: TableProps<T>) {
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState<number>(pageSize || 10);

  useEffect(() => {
    if (pageSize) setRowsPerPage(pageSize);
  }, [pageSize]);

  const handleSort = (key: string) => {
    setSortConfig((prev) => {
      if (prev?.key === key && prev.direction === "asc") {
        return { key, direction: "desc" };
      }
      return { key, direction: "asc" };
    });
  };

  const sortedData = useMemo(() => {
    if (!sortConfig) return data;
    return [...data].sort((a, b) => {
      const aVal = (a as Record<string, unknown>)[sortConfig.key];
      const bVal = (b as Record<string, unknown>)[sortConfig.key];
      if (aVal === bVal) return 0;
      const cmp = String(aVal ?? "") < String(bVal ?? "") ? -1 : 1;
      return sortConfig.direction === "asc" ? cmp : -cmp;
    });
  }, [data, sortConfig]);

  const isPaginated = Boolean(pageSize && pageSize > 0);
  const totalPages = isPaginated ? Math.max(1, Math.ceil(sortedData.length / rowsPerPage)) : 1;
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const displayedData = useMemo(() => {
    if (!isPaginated) return sortedData;
    const start = (safePage - 1) * rowsPerPage;
    return sortedData.slice(start, start + rowsPerPage);
  }, [isPaginated, sortedData, safePage, rowsPerPage]);

  const startIdx = isPaginated && sortedData.length > 0 ? (safePage - 1) * rowsPerPage + 1 : 0;
  const endIdx = isPaginated ? Math.min(safePage * rowsPerPage, sortedData.length) : sortedData.length;

  if (!data.length) {
    return (
      <div className="bg-white rounded-stripe-lg border border-border-light py-12 px-4 text-center">
        <Inbox className="h-9 w-9 text-neutral-300 mx-auto mb-2" />
        <p className="text-sm font-medium text-neutral-500">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className={cn("bg-white rounded-stripe-lg border border-border-light overflow-hidden", className)}>
      <div className="overflow-x-auto w-full">
        <table className="w-full min-w-max text-left border-collapse">
          <thead className="bg-neutral-50 border-b border-border-light">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={{ width: col.width }}
                  onClick={() => col.sortable && handleSort(col.key)}
                  className={cn(
                    "px-4 py-3 text-xs font-bold text-neutral-600 uppercase tracking-wider whitespace-nowrap",
                    col.sortable && "cursor-pointer select-none hover:bg-neutral-100"
                  )}
                >
                  <div className="inline-flex items-center gap-1.5">
                    {col.header}
                    {col.sortable && (
                      <span className="inline-flex flex-col text-neutral-400">
                        <ChevronUp
                          className={cn(
                            "h-3 w-3 -mb-1",
                            sortConfig?.key === col.key && sortConfig.direction === "asc" && "text-primary-600"
                          )}
                        />
                        <ChevronDown
                          className={cn(
                            "h-3 w-3",
                            sortConfig?.key === col.key && sortConfig.direction === "desc" && "text-primary-600"
                          )}
                        />
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light">
            {displayedData.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                onClick={(e) => {
                  if (!onRowClick) return;
                  const target = e.target as HTMLElement;
                  if (target.closest("button, a, input, select, textarea, [role='button']")) return;
                  onRowClick(row, rowIndex);
                }}
                className={cn(
                  "transition-colors",
                  onRowClick ? "cursor-pointer hover:bg-primary-50/40" : "hover:bg-neutral-50/70"
                )}
              >
                {columns.map((col) => {
                  const val = (row as Record<string, unknown>)[col.key];
                  return (
                    <td key={col.key} className="px-4 py-3.5 text-sm text-neutral-800 whitespace-nowrap">
                      {col.render ? col.render(val, row, rowIndex) : String(val ?? "-")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isPaginated && sortedData.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border-light px-4 py-3 bg-neutral-50/60 text-xs text-neutral-600">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Showing <strong className="text-neutral-900">{startIdx}–{endIdx}</strong> of{" "}
              <strong className="text-neutral-900">{sortedData.length}</strong>
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Rows:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="h-7 rounded-lg border border-border bg-white px-2 text-xs font-semibold text-neutral-800 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              >
                {pageSizeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold text-neutral-800">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Table;
