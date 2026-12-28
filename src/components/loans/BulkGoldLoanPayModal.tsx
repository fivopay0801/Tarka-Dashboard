"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Banknote, CheckCircle2, Coins, Loader2 } from "lucide-react";
import {
  Button,
  Input,
  Modal,
  PaymentModeDetailsInput,
  PAYMENT_MODE_OPTIONS,
  Select,
  buildPaymentDetailsPayload,
  computeDenominationsTotal,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  INR_DENOMINATIONS,
  isPaymentModeValid,
  useToast,
} from "@/components/ui";
import { formatINR } from "@/lib/utils";
import {
  tarkaApi,
  type BackendGoldLoan,
  type BackendGoldLoanPaySummary,
} from "@/services/tarkaApi";
import type {
  CashDenominationsPayload,
  GoldLoanRecord,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

export type BulkLoanActionMode =
  | "interest_only"
  | "interest_plus_principal"
  | "foreclose";

export function isLoanPayable(loan: GoldLoanRecord): boolean {
  if (loan.status === "Closed" || loan.status === "Pending Review") {
    return false;
  }
  if (loan.disbursementStatus && loan.disbursementStatus !== "disbursed") {
    return false;
  }
  return loan.outstandingPrincipal > 0 || loan.monthlyInterestDue > 0;
}

function buildDenominationsForAmount(amount: number): CashDenominationsPayload {
  let remaining = Math.max(0, Math.round(amount));
  const notes: Record<string, number> = {};
  for (const denom of INR_DENOMINATIONS) {
    const count = Math.floor(remaining / denom);
    notes[String(denom)] = count;
    remaining -= count * denom;
  }
  return {
    notes,
    total: computeDenominationsTotal(notes),
  };
}

export interface BulkGoldLoanPayModalProps {
  isOpen: boolean;
  onClose: () => void;
  loans: GoldLoanRecord[];
  defaultMode?: BulkLoanActionMode;
  onCompleted: (updatedLoans: BackendGoldLoan[]) => void | Promise<void>;
}

interface LoanPayRowState {
  loan: GoldLoanRecord;
  summary: BackendGoldLoanPaySummary | null;
  mode: BulkLoanActionMode;
  principalInput: string;
  summaryError?: string;
}

export function BulkGoldLoanPayModal({
  isOpen,
  onClose,
  loans,
  defaultMode = "interest_only",
  onCompleted,
}: BulkGoldLoanPayModalProps) {
  const { addToast } = useToast();

  const [rows, setRows] = useState<LoanPayRowState[]>([]);
  const [globalMode, setGlobalMode] = useState<BulkLoanActionMode>(defaultMode);
  const [loadingSummaries, setLoadingSummaries] = useState(false);
  const [collectionMethod, setCollectionMethod] = useState<PaymentMode>("Cash");
  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );
  const [paidByInput, setPaidByInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progressText, setProgressText] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setGlobalMode(defaultMode);
    setCollectionMethod("Cash");
    setCashDenominations(createEmptyDenominations());
    setPaymentDetails(createEmptyPaymentDetails());
    setPaidByInput("");
    setProgressText("");

    const initialRows: LoanPayRowState[] = loans.map((loan) => {
      const defaultPart = Math.min(
        loan.minPrincipalRule || 500,
        loan.outstandingPrincipal || 0
      );
      return {
        loan,
        summary: null,
        mode: defaultMode,
        principalInput: defaultPart > 0 ? String(defaultPart) : "0",
      };
    });
    setRows(initialRows);

    if (loans.length === 0) return;

    setLoadingSummaries(true);
    Promise.allSettled(loans.map((l) => tarkaApi.getGoldLoanPaySummary(l.id)))
      .then((results) => {
        if (!active) return;
        setRows(
          loans.map((loan, idx) => {
            const res = results[idx];
            if (res.status === "fulfilled") {
              const s = res.value;
              const minPart = Math.min(
                Number(s.min_principal_payment || loan.minPrincipalRule || 500),
                Number(s.outstanding_principal || loan.outstandingPrincipal || 0)
              );
              return {
                loan,
                summary: s,
                mode: defaultMode,
                principalInput: minPart > 0 ? String(minPart) : "0",
              };
            }
            const fallbackPart = Math.min(
              loan.minPrincipalRule || 500,
              loan.outstandingPrincipal || 0
            );
            return {
              loan,
              summary: null,
              mode: defaultMode,
              principalInput: fallbackPart > 0 ? String(fallbackPart) : "0",
              summaryError: "Using cached figures",
            };
          })
        );
      })
      .finally(() => {
        if (active) setLoadingSummaries(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, loans, defaultMode]);

  const applyGlobalMode = (nextMode: BulkLoanActionMode) => {
    setGlobalMode(nextMode);
    setRows((prev) => prev.map((r) => ({ ...r, mode: nextMode })));
  };

  const setRowMode = (loanId: string, nextMode: BulkLoanActionMode) => {
    setRows((prev) =>
      prev.map((r) => (r.loan.id === loanId ? { ...r, mode: nextMode } : r))
    );
  };

  const setRowPrincipalInput = (loanId: string, nextValue: string) => {
    setRows((prev) =>
      prev.map((r) => (r.loan.id === loanId ? { ...r, principalInput: nextValue } : r))
    );
  };

  const computedRows = useMemo(() => {
    return rows.map((r) => {
      const interestDue = Number(
        r.summary?.interest_due ?? r.loan.monthlyInterestDue ?? 0
      );
      const principalDue = Number(
        r.summary?.outstanding_principal ?? r.loan.outstandingPrincipal ?? 0
      );
      const minPrincipalAllowed = Math.min(
        Number(r.summary?.min_principal_payment || r.loan.minPrincipalRule || 500),
        principalDue
      );
      const foreclosureTotal = Number(
        r.summary?.max_payable ?? interestDue + principalDue
      );

      let principalPart = 0;
      let payable = Math.max(0, interestDue);
      let principalError: string | undefined;

      if (r.mode === "foreclose") {
        payable = foreclosureTotal;
        principalPart = Math.max(0, foreclosureTotal - interestDue);
      } else if (r.mode === "interest_plus_principal") {
        const parsed = Math.round(Number(r.principalInput) || 0);
        if (principalDue <= 0) {
          principalError = "No principal balance";
        } else if (parsed < minPrincipalAllowed) {
          principalError = `Min ${formatINR(minPrincipalAllowed)}`;
        } else if (parsed > principalDue) {
          principalError = `Max ${formatINR(principalDue)}`;
        }
        principalPart = Math.max(0, parsed);
        payable = Math.max(0, interestDue + principalPart);
      }

      return {
        ...r,
        interestDue,
        principalDue,
        minPrincipalAllowed,
        foreclosureTotal,
        principalPart,
        payable,
        principalError,
      };
    });
  }, [rows]);

  const hasPrincipalErrors = computedRows.some((r) => Boolean(r.principalError));

  const totals = useMemo(() => {
    let totalInterest = 0;
    let totalPrincipal = 0;
    let grandTotal = 0;
    let payableCount = 0;
    for (const r of computedRows) {
      if (r.payable > 0) {
        payableCount += 1;
        totalInterest += r.interestDue;
        totalPrincipal += r.principalPart;
        grandTotal += r.payable;
      }
    }
    return { totalInterest, totalPrincipal, grandTotal, payableCount };
  }, [computedRows]);

  const isPaymentValid = isPaymentModeValid(
    collectionMethod,
    paymentDetails,
    cashDenominations,
    totals.grandTotal
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || loadingSummaries) return;

    if (hasPrincipalErrors) {
      addToast({
        type: "error",
        message: "Please fix the invalid part-principal amounts highlighted in the table.",
      });
      return;
    }

    const payableRows = computedRows.filter((r) => r.payable > 0);
    if (payableRows.length === 0 || totals.grandTotal <= 0) {
      addToast({
        type: "error",
        message: "No payable amount across the selected loans.",
      });
      return;
    }

    if (!isPaymentValid) {
      addToast({
        type: "error",
        message:
          collectionMethod === "Cash"
            ? `Cash denominations total (${formatINR(cashDenominations.total)}) must match combined payable (${formatINR(totals.grandTotal)})`
            : `Please complete all required ${collectionMethod} payment details`,
      });
      return;
    }

    setIsSubmitting(true);
    const succeededLoans: BackendGoldLoan[] = [];
    const failedMessages: string[] = [];

    try {
      for (let i = 0; i < payableRows.length; i += 1) {
        const item = payableRows[i];
        setProgressText(
          `Recording ${i + 1} of ${payableRows.length} (${item.loan.loanNo})...`
        );
        try {
          const denomPayload =
            collectionMethod === "Cash"
              ? payableRows.length === 1
                ? cashDenominations
                : buildDenominationsForAmount(item.payable)
              : undefined;

          const res = await tarkaApi.payGoldLoan(item.loan.id, {
            amount: item.payable,
            payment_mode: collectionMethod,
            cash_denominations: denomPayload,
            payment_details: buildPaymentDetailsPayload(
              collectionMethod,
              paymentDetails
            ),
            paid_by: paidByInput.trim() || null,
          });
          succeededLoans.push(res.loan);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Payment failed";
          failedMessages.push(`${item.loan.loanNo}: ${msg}`);
        }
      }

      if (succeededLoans.length > 0) {
        await onCompleted(succeededLoans);
      }

      if (failedMessages.length === 0) {
        addToast({
          type: "success",
          message: `Collected ${formatINR(totals.grandTotal)} across ${succeededLoans.length} loan(s) (${collectionMethod})`,
        });
        onClose();
      } else {
        addToast({
          type: "error",
          message: `${succeededLoans.length} succeeded, ${failedMessages.length} failed (${failedMessages[0]})`,
        });
        if (succeededLoans.length > 0) {
          onClose();
        }
      }
    } finally {
      setIsSubmitting(false);
      setProgressText("");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={`Combined Loan Collection (${loans.length} ${loans.length === 1 ? "Loan" : "Loans"})`}
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
          <div>
            <p className="text-xs font-bold text-primary-900">
              Collection Type for Selected Loans
            </p>
            <p className="text-[11px] text-primary-700">
              Choose Interest Only, Interest + Part Principal, or Foreclose for all, or adjust individual loans below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => applyGlobalMode("interest_only")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                globalMode === "interest_only"
                  ? "bg-primary-700 text-white shadow-xs"
                  : "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              Interest Only
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => applyGlobalMode("interest_plus_principal")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                globalMode === "interest_plus_principal"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              Interest + Part Principal
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => applyGlobalMode("foreclose")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                globalMode === "foreclose"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              Foreclose All
            </button>
          </div>
        </div>

        {loadingSummaries ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-neutral-600">
            <Loader2 className="h-4 w-4 animate-spin text-primary-600" />
            Loading live interest &amp; foreclosure amounts...
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-neutral-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-[11px] uppercase text-neutral-500">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Loan / Member</th>
                  <th className="px-3 py-2.5 text-right font-bold">Principal</th>
                  <th className="px-3 py-2.5 text-right font-bold">Interest Due</th>
                  <th className="px-3 py-2.5 font-bold">Action &amp; Part Principal</th>
                  <th className="px-3 py-2.5 text-right font-bold">Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {computedRows.map((r) => (
                  <tr key={r.loan.id} className="hover:bg-neutral-50/70 align-top">
                    <td className="px-3 py-2.5">
                      <p className="font-mono font-bold text-primary-800">{r.loan.loanNo}</p>
                      <p className="text-[11px] text-neutral-500">{r.loan.memberName}</p>
                      {r.summaryError && (
                        <p className="text-[10px] text-amber-700 flex items-center gap-1 mt-0.5">
                          <AlertCircle className="h-3 w-3" /> {r.summaryError}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-neutral-800 tabular-nums">
                      {formatINR(r.principalDue)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-amber-700 tabular-nums">
                      {formatINR(r.interestDue)}
                    </td>
                    <td className="px-3 py-2.5 space-y-1.5">
                      <select
                        aria-label={`Action for ${r.loan.loanNo}`}
                        value={r.mode}
                        disabled={isSubmitting}
                        onChange={(e) =>
                          setRowMode(r.loan.id, e.target.value as BulkLoanActionMode)
                        }
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs font-semibold text-neutral-800"
                      >
                        <option value="interest_only">Interest Only</option>
                        <option value="interest_plus_principal">Interest + Part Principal</option>
                        <option value="foreclose">Foreclose (Close)</option>
                      </select>
                      {r.mode === "interest_plus_principal" && (
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-neutral-600">₹</span>
                            <input
                              type="number"
                              min={r.minPrincipalAllowed}
                              max={r.principalDue}
                              step="1"
                              disabled={isSubmitting}
                              value={r.principalInput}
                              onChange={(e) =>
                                setRowPrincipalInput(r.loan.id, e.target.value)
                              }
                              aria-label={`Part principal for ${r.loan.loanNo}`}
                              className={`w-28 rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                                r.principalError
                                  ? "border-red-400 bg-red-50 text-red-900"
                                  : "border-emerald-300 bg-emerald-50/40 text-neutral-900 focus:border-primary-500"
                              }`}
                            />
                            <span className="text-[10px] text-neutral-500">
                              (Min {formatINR(r.minPrincipalAllowed)})
                            </span>
                          </div>
                          {r.principalError && (
                            <p className="text-[10px] font-semibold text-red-600 mt-0.5">
                              {r.principalError}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-neutral-900 tabular-nums">
                      {formatINR(r.payable)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <div>
            <p className="text-[11px] font-bold uppercase text-emerald-800">Total Interest</p>
            <p className="text-base font-extrabold text-neutral-900 tabular-nums">
              {formatINR(totals.totalInterest)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-emerald-800">Total Principal</p>
            <p className="text-base font-extrabold text-neutral-900 tabular-nums">
              {formatINR(totals.totalPrincipal)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-emerald-800">
              Combined Payable ({totals.payableCount} loans)
            </p>
            <p className="text-lg font-extrabold text-emerald-800 tabular-nums">
              {formatINR(totals.grandTotal)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Payment Mode"
            value={collectionMethod}
            onChange={(e) => setCollectionMethod(e.target.value as PaymentMode)}
            options={PAYMENT_MODE_OPTIONS}
          />
          <Input
            label="Paid By (Optional)"
            value={paidByInput}
            onChange={(e) => setPaidByInput(e.target.value)}
            placeholder="Name of person paying"
          />
        </div>

        <PaymentModeDetailsInput
          mode={collectionMethod}
          value={paymentDetails}
          onChange={setPaymentDetails}
          cashDenominations={cashDenominations}
          onCashDenominationsChange={setCashDenominations}
          targetAmount={totals.grandTotal}
          direction="in"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100">
          <div className="text-xs text-neutral-500">
            {progressText ? (
              <span className="font-semibold text-primary-700 flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {progressText}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Coins className="h-3.5 w-3.5 text-amber-600" />
                Each selected loan will receive its own official receipt.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isSubmitting}
              disabled={
                loadingSummaries ||
                hasPrincipalErrors ||
                totals.grandTotal <= 0 ||
                !isPaymentValid
              }
              icon={
                globalMode === "foreclose" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Banknote className="h-4 w-4" />
                )
              }
            >
              Collect {formatINR(totals.grandTotal)}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
