"use client";

import React, { useEffect, useState } from "react";
import { Banknote, CheckCircle2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { formatINR } from "@/lib/utils";
import type { CashDenominationsPayload } from "@/types";

export const INR_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

const DENOM_LABELS: Record<number, string> = {
  2000: "₹2000 Note",
  500: "₹500 Note",
  200: "₹200 Note",
  100: "₹100 Note",
  50: "₹50 Note",
  20: "₹20 Note / Coin",
  10: "₹10 Note / Coin",
  5: "₹5 Coin",
  2: "₹2 Coin",
  1: "₹1 Coin",
};

export function createEmptyDenominations(): CashDenominationsPayload {
  const notes: Record<string, number> = {};
  for (const d of INR_DENOMINATIONS) {
    notes[String(d)] = 0;
  }
  return { notes, total: 0 };
}

export function computeDenominationsTotal(notes: Record<string, number>): number {
  return INR_DENOMINATIONS.reduce(
    (sum, denom) => sum + denom * Math.max(0, Math.floor(Number(notes[String(denom)] || 0))),
    0
  );
}

export function formatDenominationParts(
  denoms?: CashDenominationsPayload | null
): Array<{ denom: number; count: number; subtotal: number }> {
  if (!denoms?.notes) return [];
  return INR_DENOMINATIONS.map((denom) => {
    const count = Math.max(0, Math.floor(Number(denoms.notes[String(denom)] || 0)));
    return { denom, count, subtotal: denom * count };
  }).filter((p) => p.count > 0);
}

export interface CashDenominationInputProps {
  value: CashDenominationsPayload;
  onChange: (next: CashDenominationsPayload) => void;
  targetAmount: number;
  direction?: "in" | "out";
  disabled?: boolean;
  heading?: string;
  helperText?: string;
  allowZeroTarget?: boolean;
  showTargetCash?: boolean;
}

export function CashDenominationInput({
  value,
  onChange,
  targetAmount,
  direction = "in",
  disabled = false,
  heading,
  helperText,
  allowZeroTarget = false,
  showTargetCash = true,
}: CashDenominationInputProps) {
  const roundedTarget = Math.max(0, Math.round(Number(targetAmount) || 0));
  const receivedTotal = computeDenominationsTotal(value.notes);
  const changeNotes = value.change_notes || {};
  const changeTotal = computeDenominationsTotal(changeNotes);
  const showChangeSection =
    direction === "in" && showTargetCash && roundedTarget > 0 && receivedTotal > roundedTarget;
  const effectiveChangeTotal = showChangeSection ? changeTotal : 0;
  const total = receivedTotal - effectiveChangeTotal;
  const diff = roundedTarget - total;
  const isMatched =
    showTargetCash && diff === 0 && (allowZeroTarget || roundedTarget > 0);
  const footerClass = !showTargetCash
    ? "bg-emerald-100/70 border-emerald-300 text-emerald-900"
    : isMatched
      ? "bg-emerald-100/70 border-emerald-300 text-emerald-900"
      : "bg-amber-50 border-amber-200 text-amber-900";

  const [rows, setRows] = useState<number[]>(() => {
    const nonZero = INR_DENOMINATIONS.filter((d) => Number(value.notes[String(d)] || 0) > 0);
    return nonZero.length > 0 ? [...nonZero] : [500];
  });
  const [changeRows, setChangeRows] = useState<number[]>(() => {
    const nonZero = INR_DENOMINATIONS.filter((d) => Number(changeNotes[String(d)] || 0) > 0);
    return nonZero.length > 0 ? [...nonZero] : [200];
  });

  // Sync rows if external value has non-zero denominations not yet shown
  useEffect(() => {
    const nonZero = INR_DENOMINATIONS.filter((d) => Number(value.notes[String(d)] || 0) > 0);
    if (nonZero.length > 0) {
      setRows((prev) => {
        const missing = nonZero.filter((d) => !prev.includes(d));
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }
  }, [value.notes]);

  const emitChange = (nextNotes: Record<string, number>, nextChangeNotes: Record<string, number>) => {
    const nextReceived = computeDenominationsTotal(nextNotes);
    const nextChange = computeDenominationsTotal(nextChangeNotes);
    if (nextChange > 0) {
      onChange({
        notes: nextNotes,
        change_notes: nextChangeNotes,
        received_total: nextReceived,
        change_total: nextChange,
        total: nextReceived - nextChange,
      });
    } else {
      onChange({
        notes: nextNotes,
        total: nextReceived,
      });
    }
  };

  const updateCount = (denom: number, raw: string) => {
    const count = Math.max(0, Math.floor(Number(raw) || 0));
    const nextNotes = { ...value.notes, [String(denom)]: count };
    emitChange(nextNotes, changeNotes);
  };

  const handleChangeDenom = (rowIndex: number, nextDenom: number) => {
    const prevDenom = rows[rowIndex];
    if (prevDenom === nextDenom) return;
    const prevCount = Math.max(0, Math.floor(Number(value.notes[String(prevDenom)] || 0)));
    const nextNotes = {
      ...value.notes,
      [String(prevDenom)]: 0,
      [String(nextDenom)]: prevCount,
    };
    setRows((prev) => prev.map((d, idx) => (idx === rowIndex ? nextDenom : d)));
    emitChange(nextNotes, changeNotes);
  };

  const handleAddRow = () => {
    const nextAvailable = INR_DENOMINATIONS.find((d) => !rows.includes(d) && d <= 500) ??
      INR_DENOMINATIONS.find((d) => !rows.includes(d));
    if (nextAvailable === undefined) return;
    setRows((prev) => [...prev, nextAvailable]);
  };

  const handleRemoveRow = (rowIndex: number) => {
    if (rows.length <= 1) return;
    const removedDenom = rows[rowIndex];
    const nextNotes = { ...value.notes, [String(removedDenom)]: 0 };
    setRows((prev) => prev.filter((_, idx) => idx !== rowIndex));
    emitChange(nextNotes, changeNotes);
  };

  const updateChangeCount = (denom: number, raw: string) => {
    const count = Math.max(0, Math.floor(Number(raw) || 0));
    const nextChange = { ...changeNotes, [String(denom)]: count };
    emitChange(value.notes, nextChange);
  };

  const handleChangeReturnDenom = (rowIndex: number, nextDenom: number) => {
    const prevDenom = changeRows[rowIndex];
    if (prevDenom === nextDenom) return;
    const prevCount = Math.max(0, Math.floor(Number(changeNotes[String(prevDenom)] || 0)));
    const nextChange = {
      ...changeNotes,
      [String(prevDenom)]: 0,
      [String(nextDenom)]: prevCount,
    };
    setChangeRows((prev) => prev.map((d, idx) => (idx === rowIndex ? nextDenom : d)));
    emitChange(value.notes, nextChange);
  };

  const handleAddChangeRow = () => {
    const nextAvailable = INR_DENOMINATIONS.find((d) => !changeRows.includes(d) && d <= 200) ??
      INR_DENOMINATIONS.find((d) => !changeRows.includes(d));
    if (nextAvailable === undefined) return;
    setChangeRows((prev) => [...prev, nextAvailable]);
  };

  const handleRemoveChangeRow = (rowIndex: number) => {
    if (changeRows.length <= 1) return;
    const removedDenom = changeRows[rowIndex];
    const nextChange = { ...changeNotes, [String(removedDenom)]: 0 };
    setChangeRows((prev) => prev.filter((_, idx) => idx !== rowIndex));
    emitChange(value.notes, nextChange);
  };

  const handleReset = () => {
    setRows([500]);
    setChangeRows([200]);
    onChange(createEmptyDenominations());
  };

  const canAddMore = rows.length < INR_DENOMINATIONS.length;

  return (
    <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Banknote className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-neutral-900">
              {heading || `Branch Cash Denominations (${direction === "in" ? "Cash Received" : "Cash Paid Out"})`}
            </p>
            <p className="text-[11px] text-neutral-600">
              {helperText || "Select note/coin denomination & enter count — recorded in Ledger"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-600 hover:text-neutral-900 px-2.5 py-1 rounded-lg bg-white border border-border cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" />
            Clear
          </button>
        </div>
      </div>

      {/* Dynamic Dropdown + Count Rows */}
      <div className="space-y-2">
        {rows.map((denom, idx) => {
          const count = value.notes[String(denom)] || 0;
          const subtotal = denom * count;
          return (
            <div
              key={`${denom}-${idx}`}
              className="grid grid-cols-12 items-center gap-2 rounded-xl border border-border-light bg-white p-2"
            >
              <div className="col-span-5 sm:col-span-5">
                <select
                  disabled={disabled}
                  aria-label={`Denomination row ${idx + 1}`}
                  value={denom}
                  onChange={(e) => handleChangeDenom(idx, Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-border bg-neutral-50 px-2.5 text-xs font-bold text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  {INR_DENOMINATIONS.map((opt) => {
                    const usedElsewhere = opt !== denom && rows.includes(opt);
                    return (
                      <option key={opt} value={opt} disabled={usedElsewhere}>
                        {DENOM_LABELS[opt]}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="col-span-3 sm:col-span-3">
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={disabled}
                  aria-label={`Quantity of ₹${denom}`}
                  value={count === 0 ? "" : String(count)}
                  placeholder="Count"
                  onChange={(e) => updateCount(denom, e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-neutral-50 px-2.5 text-xs font-bold text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div className="col-span-3 sm:col-span-3 text-right pr-1">
                <span
                  className={`text-xs font-extrabold ${
                    subtotal > 0 ? "text-emerald-700" : "text-neutral-400"
                  }`}
                >
                  {subtotal > 0 ? formatINR(subtotal) : "₹0"}
                </span>
              </div>

              <div className="col-span-1 flex justify-end">
                {rows.length > 1 ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemoveRow(idx)}
                    aria-label="Remove denomination row"
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span className="w-6" />
                )}
              </div>
            </div>
          );
        })}

        {canAddMore && (
          <button
            type="button"
            disabled={disabled}
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-900 px-3 py-1.5 rounded-xl border border-dashed border-emerald-300 bg-white/80 hover:bg-emerald-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Note / Coin
          </button>
        )}
      </div>

      {/* Change Returned Section (when cash received > target) */}
      {showChangeSection && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-amber-900">
                Change Returned (Cash Given Back)
              </p>
              <p className="text-[11px] text-amber-700">
                Received {formatINR(receivedTotal)} • Return{" "}
                <strong>{formatINR(receivedTotal - roundedTarget)}</strong> change
              </p>
            </div>
            <span className="text-xs font-bold text-amber-900">
              Change: {formatINR(changeTotal)}
            </span>
          </div>

          <div className="space-y-2">
            {changeRows.map((denom, idx) => {
              const count = Math.max(0, Math.floor(Number(changeNotes[String(denom)] || 0)));
              const subtotal = denom * count;
              const availableDenoms = INR_DENOMINATIONS.filter(
                (d) => d === denom || !changeRows.includes(d)
              );

              return (
                <div
                  key={`change-${denom}-${idx}`}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2"
                >
                  <div className="col-span-5 sm:col-span-5">
                    <select
                      aria-label="Change denomination"
                      disabled={disabled}
                      value={denom}
                      onChange={(e) => handleChangeReturnDenom(idx, Number(e.target.value))}
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-bold text-neutral-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 disabled:opacity-50"
                    >
                      {availableDenoms.map((d) => (
                        <option key={d} value={d}>
                          {DENOM_LABELS[d]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-4 sm:col-span-4">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      disabled={disabled}
                      value={count === 0 ? "" : count}
                      onChange={(e) => updateChangeCount(denom, e.target.value)}
                      placeholder="Count"
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-bold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 disabled:bg-neutral-50"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-2 text-right text-xs font-extrabold text-amber-800">
                    {formatINR(subtotal)}
                  </div>

                  <div className="col-span-1 flex justify-end">
                    {changeRows.length > 1 && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleRemoveChangeRow(idx)}
                        className="p-1 text-neutral-400 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-40"
                        title="Remove denomination"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {changeRows.length < INR_DENOMINATIONS.length && (
              <button
                type="button"
                disabled={disabled}
                onClick={handleAddChangeRow}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:text-amber-950 px-3 py-1.5 rounded-xl border border-dashed border-amber-300 bg-white/80 hover:bg-amber-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Note / Coin
              </button>
            )}
          </div>
        </div>
      )}

      {/* Match Status Footer */}
      <div
        className={`rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border ${footerClass}`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span>
            {showTargetCash ? "Denomination Total" : "Opening Cash Count"}:{" "}
            <strong className="font-extrabold">{formatINR(total)}</strong>
          </span>
          {showTargetCash && (
            <span>
              Target Cash: <strong className="font-extrabold">{formatINR(roundedTarget)}</strong>
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 font-extrabold">
          {!showTargetCash ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              Count recorded
            </>
          ) : isMatched ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              Matched
            </>
          ) : diff > 0 ? (
            `Short by ${formatINR(diff)}`
          ) : (
            `Excess by ${formatINR(Math.abs(diff))}`
          )}
        </span>
      </div>
    </div>
  );
}
