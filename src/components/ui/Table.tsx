"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Inbox } from "lucide-react";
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
}

export function Table<T extends object>({
  data,
  columns,
  emptyMessage = "No records found",
  onRowClick,
  className,
}: TableProps<T>) {
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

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
            {sortedData.map((row, rowIndex) => (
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
    </div>
  );
}

export default Table;
