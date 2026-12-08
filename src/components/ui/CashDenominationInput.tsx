"use client";

import React from "react";
import { Banknote, CheckCircle2, RotateCcw } from "lucide-react";
import { formatINR } from "@/lib/utils";
import type { CashDenominationsPayload } from "@/types";

export const INR_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

export function createEmptyDenominations(): CashDenominationsPayload {
  const notes: Record<string, number> = {};
  for (const d of INR_DENOMINATIONS) {
    notes[String(d)] = 0;
  }
  return { notes, total: 0 };
}

export function computeDenominationsTotal(notes: Record<string, number>): number {
  return INR_DENOMINATIONS.reduce(
    (sum, denom) => sum + denom * (Math.max(0, Math.floor(Number(notes[String(denom)] || 0)))),
    0
  );
}

export function formatDenominationParts(denoms?: CashDenominationsPayload | null): Array<{ denom: number; count: number; subtotal: number }> {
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
}

export function CashDenominationInput({
  value,
  onChange,
  targetAmount,
  direction = "in",
  disabled = false,
}: CashDenominationInputProps) {
  const roundedTarget = Math.max(0, Math.round(Number(targetAmount) || 0));
  const total = computeDenominationsTotal(value.notes);
  const diff = roundedTarget - total;
  const isMatched = roundedTarget > 0 && diff === 0;

  const updateCount = (denom: number, raw: string) => {
    const count = Math.max(0, Math.floor(Number(raw) || 0));
    const nextNotes = { ...value.notes, [String(denom)]: count };
    onChange({
      notes: nextNotes,
      total: computeDenominationsTotal(nextNotes),
    });
  };

  const handleReset = () => {
    onChange(createEmptyDenominations());
  };

  return (
    <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/35 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Banknote className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-neutral-900">
              Branch Cash Denominations ({direction === "in" ? "Cash Received" : "Cash Paid Out"})
            </p>
            <p className="text-[11px] text-neutral-600">
              Enter physical note &amp; coin counts — recorded directly in Ledger
            </p>
          </div>
        </div>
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

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {INR_DENOMINATIONS.map((denom) => {
          const count = value.notes[String(denom)] || 0;
          const subtotal = denom * count;
          return (
            <div
              key={denom}
              className={`rounded-xl border p-2.5 bg-white transition-colors ${
                count > 0 ? "border-emerald-400 ring-1 ring-emerald-200" : "border-border-light"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] mb-1.5">
                <span className="font-extrabold text-neutral-900">₹{denom}</span>
                <span className="font-semibold text-neutral-500">
                  {denom >= 10 ? "Note" : "Coin"}
                </span>
              </div>
              <input
                type="number"
                min={0}
                step={1}
                disabled={disabled}
                aria-label={`Quantity of ₹${denom}`}
                value={count === 0 ? "" : String(count)}
                placeholder="0"
                onChange={(e) => updateCount(denom, e.target.value)}
                className="h-8 w-full rounded-lg border border-border bg-neutral-50 px-2 text-xs font-bold text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              <p className="text-[10px] font-semibold text-emerald-700 mt-1 text-right">
                {subtotal > 0 ? formatINR(subtotal) : "₹0"}
              </p>
            </div>
          );
        })}
      </div>

      <div
        className={`rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border ${
          isMatched
            ? "bg-emerald-100/70 border-emerald-300 text-emerald-900"
            : "bg-amber-50 border-amber-200 text-amber-900"
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Denomination Total: <strong className="font-extrabold">{formatINR(total)}</strong>
          </span>
          <span>
            Target Cash: <strong className="font-extrabold">{formatINR(roundedTarget)}</strong>
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-extrabold">
          {isMatched ? (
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
