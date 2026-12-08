"use client";

import React from "react";
import { Building2, Calendar, FileCheck, QrCode } from "lucide-react";
import { CashDenominationInput } from "./CashDenominationInput";
import { Input } from "./Input";
import { Select } from "./Select";
import type {
  CashDenominationsPayload,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

export const PAYMENT_MODE_OPTIONS: Array<{ label: string; value: PaymentMode }> = [
  { label: "Cash", value: "Cash" },
  { label: "UPI", value: "UPI" },
  { label: "Bank Transfer", value: "Bank Transfer" },
  { label: "Cheque", value: "Cheque" },
];

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createEmptyPaymentDetails(): PaymentDetailsPayload {
  const today = getTodayIsoDate();
  return {
    upi_id: "",
    transfer_type: "NEFT",
    bank_name: "",
    account_no: "",
    transaction_id: "",
    cheque_no: "",
    cheque_date: today,
    payment_date: today,
  };
}

const UPI_REGEX = /^[^\s@]+@[^\s@]+$/;

export function isPaymentModeValid(
  mode: string,
  details: PaymentDetailsPayload,
  cashDenominations: CashDenominationsPayload,
  targetAmount: number
): boolean {
  const roundedTarget = Math.max(0, Math.round(Number(targetAmount) || 0));
  if (mode === "Cash") {
    return roundedTarget > 0 && cashDenominations.total === roundedTarget;
  }
  if (mode === "UPI") {
    return (
      UPI_REGEX.test((details.upi_id || "").trim()) &&
      (details.transaction_id || "").trim().length >= 4
    );
  }
  if (mode === "Bank Transfer") {
    return (
      (details.bank_name || "").trim().length >= 2 &&
      (details.transaction_id || "").trim().length >= 4
    );
  }
  if (mode === "Cheque") {
    return (
      (details.cheque_no || "").trim().length >= 4 &&
      (details.bank_name || "").trim().length >= 2 &&
      Boolean((details.cheque_date || "").trim())
    );
  }
  return false;
}

export function buildPaymentDetailsPayload(
  mode: string,
  details: PaymentDetailsPayload
): PaymentDetailsPayload | undefined {
  if (mode === "Cash") return undefined;
  if (mode === "UPI") {
    return {
      upi_id: (details.upi_id || "").trim(),
      transaction_id: (details.transaction_id || "").trim(),
      payment_date: details.payment_date || getTodayIsoDate(),
    };
  }
  if (mode === "Bank Transfer") {
    return {
      transfer_type: details.transfer_type || "NEFT",
      bank_name: (details.bank_name || "").trim(),
      account_no: (details.account_no || "").trim() || undefined,
      transaction_id: (details.transaction_id || "").trim(),
      payment_date: details.payment_date || getTodayIsoDate(),
    };
  }
  if (mode === "Cheque") {
    return {
      cheque_no: (details.cheque_no || "").trim(),
      bank_name: (details.bank_name || "").trim(),
      cheque_date: details.cheque_date || getTodayIsoDate(),
    };
  }
  return undefined;
}

export function formatPaymentDetailsSummary(
  mode?: string | null,
  details?: PaymentDetailsPayload | null,
  reference?: string | null
): string {
  if (!mode || mode === "Cash") return "";
  const ref = reference || details?.transaction_id || details?.cheque_no || "";
  if (mode === "UPI") {
    return [details?.upi_id ? `UPI: ${details.upi_id}` : "", ref ? `Ref: ${ref}` : ""]
      .filter(Boolean)
      .join(" • ");
  }
  if (mode === "Bank Transfer") {
    const bank = [details?.transfer_type, details?.bank_name].filter(Boolean).join(" ");
    return [
      bank,
      details?.account_no ? `A/c ${details.account_no}` : "",
      ref ? `UTR: ${ref}` : "",
    ]
      .filter(Boolean)
      .join(" • ");
  }
  if (mode === "Cheque") {
    return [
      ref ? `Cheque #${ref}` : "",
      details?.bank_name || "",
      details?.cheque_date || "",
    ]
      .filter(Boolean)
      .join(" • ");
  }
  return ref ? `Ref: ${ref}` : "";
}

export interface PaymentModeDetailsInputProps {
  mode: PaymentMode;
  value: PaymentDetailsPayload;
  onChange: (next: PaymentDetailsPayload) => void;
  cashDenominations: CashDenominationsPayload;
  onCashDenominationsChange: (next: CashDenominationsPayload) => void;
  targetAmount: number;
  direction?: "in" | "out";
  hideTransactionId?: boolean;
  disabled?: boolean;
}

export function PaymentModeDetailsInput({
  mode,
  value,
  onChange,
  cashDenominations,
  onCashDenominationsChange,
  targetAmount,
  direction = "in",
  hideTransactionId = false,
  disabled = false,
}: PaymentModeDetailsInputProps) {
  if (mode === "Cash") {
    return (
      <CashDenominationInput
        value={cashDenominations}
        onChange={onCashDenominationsChange}
        targetAmount={targetAmount}
        direction={direction}
        disabled={disabled}
      />
    );
  }

  if (mode === "UPI") {
    const upiValid = UPI_REGEX.test((value.upi_id || "").trim());
    const txnValid = (value.transaction_id || "").trim().length >= 4;
    return (
      <div className="rounded-2xl border border-blue-200/90 bg-blue-50/35 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <QrCode className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-neutral-900">UPI Payment Details</p>
            <p className="text-[11px] text-neutral-600">
              Mandatory UPI ID and Transaction Reference — recorded in Ledger
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="UPI ID (VPA) *"
            placeholder="name@okaxis"
            value={value.upi_id || ""}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, upi_id: e.target.value })}
            error={value.upi_id && !upiValid ? "Enter valid UPI ID (e.g. name@bank)" : undefined}
            required
          />
          {!hideTransactionId && (
            <Input
              label="UPI Transaction ID / RRN *"
              placeholder="e.g. 412345678901"
              value={value.transaction_id || ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, transaction_id: e.target.value })}
              error={value.transaction_id && !txnValid ? "Min 4 characters" : undefined}
              required
            />
          )}
          <Input
            label="Payment Date"
            type="date"
            value={value.payment_date || getTodayIsoDate()}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, payment_date: e.target.value })}
            leftIcon={<Calendar className="h-4 w-4" />}
          />
        </div>
      </div>
    );
  }

  if (mode === "Bank Transfer") {
    const txnValid = (value.transaction_id || "").trim().length >= 4;
    return (
      <div className="rounded-2xl border border-indigo-200/90 bg-indigo-50/35 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-neutral-900">Bank Transfer Details</p>
            <p className="text-[11px] text-neutral-600">
              Mandatory Bank Name and UTR / Reference Number — recorded in Ledger
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Select
            label="Transfer Type *"
            value={value.transfer_type || "NEFT"}
            disabled={disabled}
            onChange={(e) =>
              onChange({
                ...value,
                transfer_type: e.target.value as "NEFT" | "RTGS" | "IMPS",
              })
            }
            options={[
              { label: "NEFT", value: "NEFT" },
              { label: "RTGS", value: "RTGS" },
              { label: "IMPS", value: "IMPS" },
            ]}
          />
          <Input
            label="Bank Name *"
            placeholder="e.g. State Bank of India"
            value={value.bank_name || ""}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, bank_name: e.target.value })}
            required
          />
          <Input
            label="Account No. (Optional)"
            placeholder="Full or last 4 digits"
            value={value.account_no || ""}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, account_no: e.target.value })}
          />
          {!hideTransactionId && (
            <Input
              label="UTR / Reference No. *"
              placeholder="e.g. SBIN000123456"
              value={value.transaction_id || ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, transaction_id: e.target.value })}
              error={value.transaction_id && !txnValid ? "Min 4 characters" : undefined}
              required
            />
          )}
          <Input
            label="Value / Payment Date"
            type="date"
            value={value.payment_date || getTodayIsoDate()}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, payment_date: e.target.value })}
            leftIcon={<Calendar className="h-4 w-4" />}
          />
        </div>
      </div>
    );
  }

  if (mode === "Cheque") {
    const chqValid = (value.cheque_no || "").trim().length >= 4;
    return (
      <div className="rounded-2xl border border-amber-200/90 bg-amber-50/35 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <FileCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-neutral-900">Cheque Details</p>
            <p className="text-[11px] text-neutral-600">
              Mandatory Cheque Number, Bank Name, and Cheque Date — recorded in Ledger
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Cheque Number *"
            placeholder="e.g. 458921"
            value={value.cheque_no || ""}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, cheque_no: e.target.value })}
            error={value.cheque_no && !chqValid ? "Min 4 characters" : undefined}
            required
          />
          <Input
            label="Bank Name *"
            placeholder="e.g. HDFC Bank"
            value={value.bank_name || ""}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, bank_name: e.target.value })}
            required
          />
          <Input
            label="Cheque Date *"
            type="date"
            value={value.cheque_date || getTodayIsoDate()}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, cheque_date: e.target.value })}
            leftIcon={<Calendar className="h-4 w-4" />}
            required
          />
        </div>
      </div>
    );
  }

  return null;
}
