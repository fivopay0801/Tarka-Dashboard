"use client";

import React from "react";
import { Banknote, CheckCircle2, RotateCcw } from "lucide-react";
import { formatINR } from "@/lib/utils";
import type { CashDenominationsPayload } from "@/types";

export const INR_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

const DENOM_LABELS: Record<number, string> = {
  2000: "₹2,000 Note",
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

  const updateChangeCount = (denom: number, raw: string) => {
    const count = Math.max(0, Math.floor(Number(raw) || 0));
    const nextChange = { ...changeNotes, [String(denom)]: count };
    emitChange(value.notes, nextChange);
  };

  const handleReset = () => {
    onChange(createEmptyDenominations());
  };

  return (
    <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Banknote className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-neutral-900">
              {heading ||
                (direction === "in"
                  ? "Branch Cash Denominations (Cash Received)"
                  : "Branch Cash Denominations (Cash Disbursed)")}
            </p>
            <p className="text-[11px] text-neutral-600">
              {helperText || "Enter note/coin counts — recorded in Ledger"}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={handleReset}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-600 hover:text-neutral-900 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" />
          Clear
        </button>
      </div>

      {/* All Denominations Wide Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {INR_DENOMINATIONS.map((denom) => {
          const count = Math.max(0, Math.floor(Number(value.notes[String(denom)] || 0)));
          const subtotal = denom * count;

          return (
            <div
              key={denom}
              className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2 transition-colors ${
                count > 0
                  ? "border-emerald-300 bg-emerald-50/60"
                  : "border-emerald-200/70 bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-extrabold text-neutral-800">
                  {DENOM_LABELS[denom]}
                </span>
                <span className="text-[11px] font-extrabold text-emerald-700">
                  {formatINR(subtotal)}
                </span>
              </div>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                aria-label={`${DENOM_LABELS[denom]} count`}
                disabled={disabled}
                value={count === 0 ? "" : count}
                onChange={(e) => updateCount(denom, e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-bold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 disabled:bg-neutral-50"
              />
            </div>
          );
        })}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {INR_DENOMINATIONS.map((denom) => {
              const count = Math.max(0, Math.floor(Number(changeNotes[String(denom)] || 0)));
              const subtotal = denom * count;

              return (
                <div
                  key={`change-${denom}`}
                  className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2 transition-colors ${
                    count > 0
                      ? "border-amber-300 bg-amber-100/50"
                      : "border-amber-200/70 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold text-neutral-800">
                      {DENOM_LABELS[denom]}
                    </span>
                    <span className="text-[11px] font-extrabold text-amber-800">
                      {formatINR(subtotal)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    aria-label={`Change ${DENOM_LABELS[denom]} count`}
                    disabled={disabled}
                    value={count === 0 ? "" : count}
                    onChange={(e) => updateChangeCount(denom, e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-bold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 disabled:bg-neutral-50"
                  />
                </div>
              );
            })}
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
