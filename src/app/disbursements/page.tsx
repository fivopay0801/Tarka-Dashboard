"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Search,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  buildPaymentDetailsPayload,
  Button,
  Card,
  CashDenominationInput,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  Input,
  Modal,
  PageLoader,
  Select,
  Table,
  Tabs,
  PaymentModeDetailsInput,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  exportDisbursementVoucherPdf,
  exportToCsv,
  exportToExcel,
  exportToPdf,
  type ExportColumn,
} from "@/lib/reportExport";
import { openGoldLoanAgreementPrintPack } from "@/lib/goldLoanPrintPack";
import { mapBackendDisbursement, tarkaApi } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CashDenominationsPayload,
  DisbursementMethod,
  LoanDisbursementRecord,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

const RECORD_MODES: DisbursementMethod[] = [
  "Bank Transfer",
  "IMPS",
  "NEFT",
  "RTGS",
  "UPI",
  "Cash",
  "Cash + Online",
];

export default function LoanDisbursementPage() {
  const { user, can, isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const [records, setRecords] = useState<LoanDisbursementRecord[]>([]);
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");
  const [search, setSearch] = useState("");
  const [selectedLoan, setSelectedLoan] = useState<LoanDisbursementRecord | null>(null);
  const [receiptLoan, setReceiptLoan] = useState<LoanDisbursementRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editTxnTarget, setEditTxnTarget] = useState<LoanDisbursementRecord | null>(null);
  const [editTxnDraft, setEditTxnDraft] = useState("");
  const [isSavingTxn, setIsSavingTxn] = useState(false);

  const [recordForm, setRecordForm] = useState({
    paidToName: "",
    disbursedAmount: "",
    processingFee: "0",
    processingFeeMode: "deducted" as "deducted" | "cash_separate" | "upi_separate" | "bank_separate",
    paymentMode: "Bank Transfer" as DisbursementMethod,
    cashAmount: "",
    onlineAmount: "",
    onlineMode: "Bank Transfer" as "Bank Transfer" | "UPI",
    transactionId: "",
    remarks: "",
  });
  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [feeCashDenominations, setFeeCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );

  const isSplitMode = recordForm.paymentMode === "Cash + Online";
  const normalizedModeForDetails: PaymentMode = isSplitMode
    ? recordForm.onlineMode
    : recordForm.paymentMode === "Cash" ||
        recordForm.paymentMode === "UPI" ||
        recordForm.paymentMode === "Cheque"
      ? recordForm.paymentMode
      : "Bank Transfer";

  const splitCashNum = Math.max(0, Math.round(Number(recordForm.cashAmount) || 0));
  const splitOnlineNum = Math.max(0, Math.round(Number(recordForm.onlineAmount) || 0));

  const isDisbPaymentValid = (() => {
    const amt = Math.round(Number(recordForm.disbursedAmount) || 0);
    if (recordForm.paymentMode === "Cash") {
      return amt > 0 && cashDenominations.total === amt;
    }
    if (isSplitMode) {
      return (
        amt > 0 &&
        splitCashNum > 0 &&
        splitOnlineNum > 0 &&
        splitCashNum + splitOnlineNum === amt &&
        cashDenominations.total === splitCashNum
      );
    }
    return amt > 0;
  })();

  const feeAmountNum = Math.max(0, Math.round(Number(recordForm.processingFee) || 0));
  const isFeeDenomsValid =
    recordForm.processingFeeMode !== "cash_separate" ||
    feeAmountNum === 0 ||
    feeCashDenominations.total === feeAmountNum;

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      tarkaApi.getDisbursements(),
      tarkaApi.getGoldLoans().catch(() => []),
    ])
      .then(([rows, goldLoans]) => {
        if (cancelled) return;
        const fileNoById = new Map<string, string>();
        const fileNoByLoanNo = new Map<string, string>();
        for (const g of goldLoans) {
          if (g.file_no) {
            fileNoById.set(String(g.id), g.file_no);
            fileNoByLoanNo.set(g.loan_number, g.file_no);
          }
        }
        setRecords(
          rows.map((row) => {
            const mapped = mapBackendDisbursement(row);
            if (!mapped.fileNo) {
              mapped.fileNo =
                (mapped.goldLoanId && fileNoById.get(mapped.goldLoanId)) ||
                fileNoByLoanNo.get(mapped.loanNo) ||
                null;
            }
            return mapped;
          })
        );
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load disbursements",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const persistDemoRecords = (next: LoanDisbursementRecord[]) => {
    setRecords(next);
  };

  const openRecordModal = (loan: LoanDisbursementRecord) => {
    setIsSaving(false);
    setSelectedLoan(loan);
    setRecordForm({
      paidToName: loan.memberName,
      disbursedAmount: String(loan.netDisbursementAmount),
      processingFee: String(loan.processingFee || 0),
      processingFeeMode: "deducted",
      paymentMode: "Bank Transfer",
      cashAmount: "",
      onlineAmount: "",
      onlineMode: "Bank Transfer",
      transactionId: "",
      remarks: "",
    });
    setCashDenominations(createEmptyDenominations());
    setFeeCashDenominations(createEmptyDenominations());
    setPaymentDetails(createEmptyPaymentDetails());
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan || isSaving) return;

    const paidTo = recordForm.paidToName.trim();
    const txnId = recordForm.transactionId.trim();
    const amountNum = Number(recordForm.disbursedAmount);

    if (!paidTo) {
      addToast({ type: "error", message: "Please enter recipient name (To Whom)" });
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > selectedLoan.sanctionedAmount) {
      addToast({
        type: "error",
        message: `Amount must be between ₹1 and ${formatINR(selectedLoan.sanctionedAmount)}`,
      });
      return;
    }

    if (isBackendSession) {
      if (!isDisbPaymentValid) {
        addToast({
          type: "error",
          message:
            recordForm.paymentMode === "Cash"
              ? `Cash denominations total (${formatINR(cashDenominations.total)}) must match disbursed amount (${formatINR(amountNum)})`
              : isSplitMode
                ? `Split amounts (Cash ${formatINR(splitCashNum)} + Online ${formatINR(splitOnlineNum)}) must equal ${formatINR(amountNum)} and cash denominations (${formatINR(cashDenominations.total)}) must match Cash amount`
                : `Please complete all required ${recordForm.paymentMode} payment details`,
        });
        return;
      }
      if (!isFeeDenomsValid) {
        addToast({
          type: "error",
          message: `Processing fee cash denominations (${formatINR(feeCashDenominations.total)}) must match processing fee (${formatINR(feeAmountNum)})`,
        });
        return;
      }
      setIsSaving(true);
      try {
        const mergedDetails =
          recordForm.paymentMode === "Cash"
            ? undefined
            : buildPaymentDetailsPayload(normalizedModeForDetails, {
                ...paymentDetails,
                transfer_type:
                  recordForm.paymentMode === "IMPS" ||
                  recordForm.paymentMode === "NEFT" ||
                  recordForm.paymentMode === "RTGS"
                    ? recordForm.paymentMode
                    : paymentDetails.transfer_type || "NEFT",
                transaction_id: txnId,
              });
        const isTopup =
          selectedLoan.disbursementType === "topup" ||
          selectedLoan.topupId != null ||
          String(selectedLoan.id).startsWith("TU-");
        if (isTopup) {
          const topupId =
            selectedLoan.topupId ?? String(selectedLoan.id).replace(/^TU-/, "");
          await tarkaApi.recordTopUpDisbursement(topupId, {
            paid_to_name: paidTo,
            disbursed_amount: amountNum,
            processing_fee: feeAmountNum,
            processing_fee_mode: recordForm.processingFeeMode,
            processing_fee_cash_denominations:
              recordForm.processingFeeMode === "cash_separate" && feeAmountNum > 0
                ? feeCashDenominations
                : undefined,
            payment_mode: recordForm.paymentMode,
            transaction_id: txnId,
            remarks: recordForm.remarks.trim() || undefined,
            cash_denominations: recordForm.paymentMode === "Cash" ? cashDenominations : undefined,
            payment_details: mergedDetails,
          });
          const refreshed = await tarkaApi.getDisbursements();
          const mappedList = refreshed.map(mapBackendDisbursement);
          setRecords(mappedList);
          setCashDenominations(createEmptyDenominations());
          setFeeCashDenominations(createEmptyDenominations());
          setPaymentDetails(createEmptyPaymentDetails());
          const updatedItem = mappedList.find((r) => r.id === selectedLoan.id) || null;
          setSelectedLoan(null);
          if (updatedItem) setReceiptLoan(updatedItem);
          addToast({
            type: "success",
            message: `Recorded Top-Up ${formatINR(amountNum)} paid to ${paidTo} (Txn: ${txnId})`,
          });
          return;
        }

        const savedItem = await tarkaApi.recordDisbursement(selectedLoan.goldLoanId || selectedLoan.id, {
          paid_to_name: paidTo,
          disbursed_amount: amountNum,
          processing_fee: feeAmountNum,
          processing_fee_mode: recordForm.processingFeeMode,
          processing_fee_cash_denominations:
            recordForm.processingFeeMode === "cash_separate" && feeAmountNum > 0
              ? feeCashDenominations
              : undefined,
          payment_mode: recordForm.paymentMode,
          cash_amount: isSplitMode ? splitCashNum : undefined,
          online_amount: isSplitMode ? splitOnlineNum : undefined,
          online_mode: isSplitMode ? recordForm.onlineMode : undefined,
          transaction_id: txnId || undefined,
          remarks: recordForm.remarks.trim() || undefined,
          cash_denominations:
            recordForm.paymentMode === "Cash" || isSplitMode ? cashDenominations : undefined,
          payment_details: mergedDetails,
        });
        const mapped = mapBackendDisbursement(savedItem);
        setRecords((prev) => prev.map((r) => (r.id === mapped.id ? mapped : r)));
        setCashDenominations(createEmptyDenominations());
        setFeeCashDenominations(createEmptyDenominations());
        setPaymentDetails(createEmptyPaymentDetails());
        setSelectedLoan(null);
        setReceiptLoan(mapped);
        addToast({
          type: "success",
          message: `Recorded ${formatINR(amountNum)} paid to ${paidTo}${txnId ? ` (Txn: ${txnId})` : ""}`,
        });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to record disbursement",
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const nowLabel = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const updatedLoan: LoanDisbursementRecord = {
      ...selectedLoan,
      status: "Disbursed",
      paidToName: paidTo,
      disbursedAmount: amountNum,
      payoutMethod: recordForm.paymentMode,
      utrReference: txnId || undefined,
      remarks: recordForm.remarks.trim() || undefined,
      disbursedAt: nowLabel,
      disbursedBy: user?.fullName || "Society Staff",
    };

    persistDemoRecords(records.map((r) => (r.id === updatedLoan.id ? updatedLoan : r)));

    setSelectedLoan(null);
    setReceiptLoan(updatedLoan);
    addToast({
      type: "success",
      message: `Recorded ${formatINR(amountNum)} paid to ${paidTo}`,
    });
  };

  const q = search.trim().toLowerCase();

  const pendingList = useMemo(
    () =>
      records.filter(
        (r) =>
          r.status === "Pending Disbursement" &&
          (!q ||
            r.loanNo.toLowerCase().includes(q) ||
            (r.fileNo || "").toLowerCase().includes(q) ||
            r.memberName.toLowerCase().includes(q) ||
            r.memberId.toLowerCase().includes(q))
      ),
    [records, q]
  );

  const historyList = useMemo(
    () =>
      records.filter(
        (r) =>
          r.status === "Disbursed" &&
          (!q ||
            r.loanNo.toLowerCase().includes(q) ||
            (r.fileNo || "").toLowerCase().includes(q) ||
            r.memberName.toLowerCase().includes(q) ||
            (r.paidToName || "").toLowerCase().includes(q) ||
            r.memberId.toLowerCase().includes(q) ||
            (r.utrReference || "").toLowerCase().includes(q))
      ),
    [records, q]
  );

  const pendingTotalAmount = records
    .filter((r) => r.status === "Pending Disbursement")
    .reduce((sum, r) => sum + r.netDisbursementAmount, 0);

  const disbursedTotalAmount = records
    .filter((r) => r.status === "Disbursed")
    .reduce((sum, r) => sum + (r.disbursedAmount ?? r.netDisbursementAmount), 0);

  const canProcess = can("disbursements:process");

  const pendingColumns: TableColumn<LoanDisbursementRecord>[] = [
    {
      key: "loanNo",
      header: t("disbursements.colLoanNo", "Loan No"),
      sortable: true,
      render: (v, row) => (
        <div>
          <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>
          {row.fileNo && (
            <p className="font-mono text-[11px] text-neutral-600">Khata / File: {row.fileNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "memberName",
      header: t("disbursements.colMember", "Member"),
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{row.memberName}</p>
          <p className="text-xs text-neutral-500">
            {row.memberId} • {row.phone}
          </p>
        </div>
      ),
    },
    {
      key: "schemeName",
      header: t("disbursements.colLoanApproval", "Loan & Approval"),
      render: (_, row) => (
        <div>
          <p className="font-medium text-neutral-800">{row.schemeName}</p>
          <p className="text-xs text-neutral-500">
            Approved {formatDateIN(row.approvedDate)} by {row.approvedBy}
          </p>
        </div>
      ),
    },
    {
      key: "netDisbursementAmount",
      header: t("disbursements.colNetPayable", "Net Payable"),
      render: (_, row) => (
        <div>
          <p className="font-extrabold text-emerald-700">{formatINR(row.netDisbursementAmount)}</p>
          <p className="text-[11px] text-neutral-500">
            Sanctioned {formatINR(row.sanctionedAmount)} • Fee {formatINR(row.processingFee)}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: t("disbursements.colStatus", "Status"),
      render: () => (
        <Badge dot variant="warning">
          Pending Recording
        </Badge>
      ),
    },
    {
      key: "id",
      header: t("disbursements.colAction", "Action"),
      render: (_, row) => (
        <Button
          size="sm"
          disabled={!canProcess}
          icon={<Banknote className="h-3.5 w-3.5" />}
          onClick={() => openRecordModal(row)}
        >
          Record Disbursement
        </Button>
      ),
    },
  ];

  const historyColumns: TableColumn<LoanDisbursementRecord>[] = [
    {
      key: "loanNo",
      header: t("disbursements.colLoanNo", "Loan No"),
      render: (v, row) => (
        <div>
          <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>
          {row.fileNo && (
            <p className="font-mono text-[11px] text-neutral-600">Khata / File: {row.fileNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "paidToName",
      header: t("disbursements.colPaidTo", "Paid To (To Whom)"),
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{row.paidToName || row.memberName}</p>
          <p className="text-xs text-neutral-500">
            {row.memberName} ({row.memberId})
          </p>
        </div>
      ),
    },
    {
      key: "netDisbursementAmount",
      header: t("disbursements.colAmountPaid", "Amount Paid"),
      render: (_, row) => (
        <span className="font-extrabold text-neutral-900">
          {formatINR(row.disbursedAmount ?? row.netDisbursementAmount)}
        </span>
      ),
    },
    {
      key: "payoutMethod",
      header: t("disbursements.colMode", "Mode"),
      render: (v) => <Badge variant="info">{String(v || "-")}</Badge>,
    },
    {
      key: "utrReference",
      header: t("disbursements.colTransactionId", "Transaction ID"),
      render: (_, row) => (
        <div className="flex items-center gap-2 text-xs">
          <div>
            <p className="font-mono font-bold text-primary-700">{row.utrReference || "—"}</p>
            {row.remarks && <p className="text-[11px] text-neutral-500 truncate max-w-44">{row.remarks}</p>}
          </div>
          {isBackendSession && row.disbursementId && (
            <button
              type="button"
              title="Edit Transaction ID"
              aria-label={`Edit Transaction ID for ${row.loanNo}`}
              onClick={() => {
                setEditTxnTarget(row);
                setEditTxnDraft(row.utrReference || "");
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 hover:text-primary-700 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>
      ),
    },
    {
      key: "disbursedAt",
      header: t("disbursements.colRecordedOn", "Recorded On"),
      render: (_, row) => (
        <div className="text-xs">
          <p className="font-medium text-neutral-800">{row.disbursedAt || "-"}</p>
          <p className="text-neutral-500">By {row.disbursedBy || "-"}</p>
        </div>
      ),
    },
    {
      key: "id",
      header: t("disbursements.colVoucher", "Voucher"),
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Download Disbursement Voucher PDF"
            aria-label={`Download PDF voucher for ${row.loanNo}`}
            onClick={async () => {
              await exportDisbursementVoucherPdf(row);
              addToast({ type: "success", message: `Downloaded ${row.loanNo} Disbursement Voucher PDF` });
            }}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
          {isBackendSession && (row.goldLoanId || row.id) && (
            <button
              type="button"
              title="Print / Export 5-Page Pledge Agreement PDF"
              aria-label={`Print 5-Page Pledge Agreement PDF for ${row.loanNo}`}
              onClick={async () => {
                try {
                  await openGoldLoanAgreementPrintPack(row.goldLoanId || row.id);
                } catch (err) {
                  addToast({
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to open 5-Page Pledge PDF",
                  });
                }
              }}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-primary-700 hover:bg-blue-100 transition-colors cursor-pointer"
            >
              <FileText className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const kpis = [
    {
      label: t("disbursements.pendingRecords", "Pending Disbursement Records"),
      value: String(records.filter((r) => r.status === "Pending Disbursement").length),
      sub: t("disbursements.pendingRecordsSub", "Approved loans awaiting entry"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Clock className="h-4 w-4" />,
    },
    {
      label: t("disbursements.pendingAmount", "Pending Amount"),
      value: formatINR(pendingTotalAmount),
      sub: t("disbursements.pendingAmountSub", "Net payable across pending queue"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-primary-700",
      icon: <Banknote className="h-4 w-4" />,
    },
    {
      label: t("disbursements.recordedDisbursements", "Recorded Disbursements"),
      value: formatINR(disbursedTotalAmount),
      sub: `${records.filter((r) => r.status === "Disbursed").length} ${t("disbursements.recordedPayoutsSuffix", "recorded payouts")}`,
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
  ];

  const handleExport = async (format: "pdf" | "excel" | "csv") => {
    const isHistory = activeTab === "history";
    const list = isHistory ? historyList : pendingList;
    const filename = isHistory ? "tarka-recorded-disbursements" : "tarka-pending-disbursements";
    const title = isHistory ? "Recorded Loan Disbursements" : "Pending Loan Disbursement Queue";
    const columns: ExportColumn[] = isHistory
      ? [
          { header: "Loan No", key: "loanNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Paid To", key: "paidToName" },
          { header: "Amount Paid", key: "disbursedAmount" },
          { header: "Mode", key: "payoutMethod" },
          { header: "Transaction ID", key: "utrReference" },
          { header: "Recorded On", key: "disbursedAt" },
          { header: "Recorded By", key: "disbursedBy" },
        ]
      : [
          { header: "Loan No", key: "loanNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Member", key: "memberName" },
          { header: "Scheme", key: "schemeName" },
          { header: "Sanctioned", key: "sanctionedAmount" },
          { header: "Net Payable", key: "netDisbursementAmount" },
          { header: "Approved Date", key: "approvedDate" },
          { header: "Status", key: "status" },
        ];

    const rows = list.map((r) => ({
      ...r,
      paidToName: r.paidToName || r.memberName,
      disbursedAmount: r.disbursedAmount ?? r.netDisbursementAmount,
    }));
    if (format === "pdf") await exportToPdf(filename, title, columns, rows);
    if (format === "excel") exportToExcel(filename, isHistory ? "Recorded" : "Pending Queue", columns, rows);
    if (format === "csv") exportToCsv(filename, columns, rows);
    addToast({ type: "success", message: `Exported ${title} as ${format.toUpperCase()}` });
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Loan Disbursements..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("nav.disbursements", "Loan Disbursement") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">
              {t("disbursements.title", "Loan Disbursement Register")}
            </h1>
            <p className="text-sm text-blue-100">
              {t(
                "disbursements.subtitle",
                "Record disbursement details for approved loans — recipient (to whom), amount paid, mode, and transaction ID."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold"
              icon={<FileText className="h-4 w-4" />}
              onClick={() => handleExport("pdf")}
            >
              {t("disbursements.exportPdf", "Export PDF")}
            </Button>
            <Button
              size="sm"
              className="bg-emerald-500 text-white hover:bg-emerald-600 font-bold"
              icon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => handleExport("excel")}
            >
              {t("disbursements.exportExcel", "Export Excel")}
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
              icon={<Download className="h-4 w-4" />}
              onClick={() => handleExport("csv")}
            >
              {t("disbursements.exportCsv", "Export CSV")}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {kpis.map((item) => (
            <div key={item.label} className={`rounded-2xl border p-4 shadow-xs ${item.cardClass}`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.iconClass}`}>
                  {item.icon}
                </div>
                <p className="text-xs font-bold text-neutral-700">{item.label}</p>
              </div>
              <p className="text-2xl font-extrabold text-neutral-900">{item.value}</p>
              <p className="text-xs text-neutral-500 mt-1">{item.sub}</p>
            </div>
          ))}
        </div>

        <Card className="rounded-2xl">
          <Input
            placeholder={t(
              "disbursements.searchPlaceholder",
              "Search by loan number, member name, recipient, member ID, or transaction ID..."
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        <Card className="rounded-2xl">
          <Tabs
            activeTab={activeTab}
            onChange={(tabId) => setActiveTab(tabId as "pending" | "history")}
            tabs={[
              {
                id: "pending",
                label: t("disbursements.tabPending", "Pending Recording"),
                badge: pendingList.length,
                content: (
                  <div className="pt-2">
                    <Table
                      data={pendingList}
                      columns={pendingColumns}
                      emptyMessage={t("disbursements.emptyPending", "All approved loans have disbursement recorded")}
                    />
                  </div>
                ),
              },
              {
                id: "history",
                label: t("disbursements.tabHistory", "Recorded Disbursements"),
                badge: historyList.length,
                content: (
                  <div className="pt-2">
                    <Table
                      data={historyList}
                      columns={historyColumns}
                      emptyMessage={t("disbursements.emptyHistory", "No disbursements recorded yet")}
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>

        {/* Simple Disbursement Recording Modal */}
        <Modal
          isOpen={!!selectedLoan}
          onClose={() => {
            if (!isSaving) setSelectedLoan(null);
          }}
          title={selectedLoan ? `Record Disbursement — ${selectedLoan.loanNo}` : "Record Disbursement"}
          subtitle={
            selectedLoan ? `${selectedLoan.memberName} (${selectedLoan.memberId}) • ${selectedLoan.schemeName}` : ""
          }
          icon={<Banknote className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isSaving} onClick={() => setSelectedLoan(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="record-disbursement-form"
                variant="success"
                disabled={
                  isSaving ||
                  !recordForm.paidToName.trim() ||
                  (Number(recordForm.disbursedAmount) || 0) <= 0 ||
                  !isDisbPaymentValid ||
                  !isFeeDenomsValid
                }
                icon={<CheckCircle2 className="h-4 w-4" />}
              >
                {isSaving ? "Saving..." : "Save Disbursement Record"}
              </Button>
            </>
          }
        >
          {selectedLoan && (
            <form id="record-disbursement-form" onSubmit={handleSaveRecord} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-neutral-500 block">Sanctioned</span>
                  <span className="text-sm font-bold text-neutral-900">
                    {formatINR(selectedLoan.sanctionedAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 block">
                    Processing Fee ({recordForm.processingFeeMode === "cash_separate" ? "Cash Separate" : "Deducted"})
                  </span>
                  <span className="text-sm font-bold text-neutral-800">
                    {recordForm.processingFeeMode === "cash_separate"
                      ? `+${formatINR(feeAmountNum)} Cash`
                      : `-${formatINR(feeAmountNum)}`}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-emerald-800 font-semibold block">Net Payable</span>
                  <span className="text-base font-extrabold text-emerald-700">
                    {formatINR(
                      recordForm.processingFeeMode === "cash_separate"
                        ? selectedLoan.sanctionedAmount
                        : Math.max(0, selectedLoan.sanctionedAmount - feeAmountNum)
                    )}
                  </span>
                </div>
              </div>

              {/* Processing Fee Mode & Editable Fee */}
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <Select
                      label="Processing Fee Collection Mode"
                      searchable={false}
                      value={recordForm.processingFeeMode}
                      onChange={(e) => {
                        const nextMode = e.target.value as
                          | "deducted"
                          | "cash_separate"
                          | "upi_separate"
                          | "bank_separate";
                        const nextNet =
                          nextMode !== "deducted"
                            ? selectedLoan.sanctionedAmount
                            : Math.max(1, selectedLoan.sanctionedAmount - feeAmountNum);
                        setRecordForm((prev) => ({
                          ...prev,
                          processingFeeMode: nextMode,
                          disbursedAmount: String(nextNet),
                        }));
                      }}
                      options={[
                        { label: "Deduct from Disbursement", value: "deducted" },
                        { label: "Separate — Cash (Full Loan Disbursed)", value: "cash_separate" },
                        { label: "Separate — UPI (Full Loan Disbursed)", value: "upi_separate" },
                        { label: "Separate — Bank Transfer (Full Loan Disbursed)", value: "bank_separate" },
                      ]}
                    />
                  </div>
                  <Input
                    label="Processing Fee (₹, Editable)"
                    type="number"
                    min="0"
                    max={selectedLoan.sanctionedAmount - 1}
                    value={recordForm.processingFee}
                    onChange={(e) => {
                      const val = e.target.value;
                      const nextFee = Math.max(0, Math.round(Number(val) || 0));
                      const nextNet =
                        recordForm.processingFeeMode !== "deducted"
                          ? selectedLoan.sanctionedAmount
                          : Math.max(1, selectedLoan.sanctionedAmount - nextFee);
                      setRecordForm((prev) => ({
                        ...prev,
                        processingFee: val,
                        disbursedAmount: String(nextNet),
                      }));
                    }}
                  />
                </div>
                {recordForm.processingFeeMode === "cash_separate" && feeAmountNum > 0 && (
                  <CashDenominationInput
                    value={feeCashDenominations}
                    onChange={setFeeCashDenominations}
                    targetAmount={feeAmountNum}
                    direction="in"
                  />
                )}
              </div>

              <Input
                label="Paid To (To Whom) *"
                placeholder="Recipient full name"
                value={recordForm.paidToName}
                onChange={(e) => setRecordForm({ ...recordForm, paidToName: e.target.value })}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Amount Paid (How Much, ₹) *"
                  type="number"
                  min="1"
                  max={selectedLoan.sanctionedAmount}
                  step="0.01"
                  value={recordForm.disbursedAmount}
                  onChange={(e) => setRecordForm({ ...recordForm, disbursedAmount: e.target.value })}
                  required
                />
                <Select
                  label="Payment Mode *"
                  value={recordForm.paymentMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as DisbursementMethod;
                    const totalAmt = Math.max(0, Math.round(Number(recordForm.disbursedAmount) || 0));
                    setRecordForm((prev) => ({
                      ...prev,
                      paymentMode: nextMode,
                      cashAmount: nextMode === "Cash + Online" ? prev.cashAmount || "" : "",
                      onlineAmount:
                        nextMode === "Cash + Online"
                          ? prev.onlineAmount || (totalAmt > 0 ? String(totalAmt) : "")
                          : "",
                    }));
                  }}
                  options={RECORD_MODES.map((m) => ({ label: m, value: m }))}
                />
              </div>

              {isSplitMode && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-3">
                  <p className="text-xs font-bold text-primary-900">
                    Split Disbursement (Cash + Online) — Total {formatINR(Number(recordForm.disbursedAmount) || 0)}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Input
                      label="Cash Amount (₹) *"
                      type="number"
                      min="1"
                      max={Math.max(1, (Number(recordForm.disbursedAmount) || 1) - 1)}
                      value={recordForm.cashAmount}
                      onChange={(e) => {
                        const cashVal = e.target.value;
                        const totalAmt = Math.max(0, Math.round(Number(recordForm.disbursedAmount) || 0));
                        const cashNum = Math.max(0, Math.round(Number(cashVal) || 0));
                        const rem = Math.max(0, totalAmt - cashNum);
                        setRecordForm((prev) => ({
                          ...prev,
                          cashAmount: cashVal,
                          onlineAmount: cashVal ? String(rem) : "",
                        }));
                      }}
                      placeholder="e.g. 30000"
                      required
                    />
                    <Input
                      label="Online Amount (₹) *"
                      type="number"
                      min="1"
                      max={Math.max(1, (Number(recordForm.disbursedAmount) || 1) - 1)}
                      value={recordForm.onlineAmount}
                      onChange={(e) => {
                        const onlineVal = e.target.value;
                        const totalAmt = Math.max(0, Math.round(Number(recordForm.disbursedAmount) || 0));
                        const onlineNum = Math.max(0, Math.round(Number(onlineVal) || 0));
                        const rem = Math.max(0, totalAmt - onlineNum);
                        setRecordForm((prev) => ({
                          ...prev,
                          onlineAmount: onlineVal,
                          cashAmount: onlineVal ? String(rem) : "",
                        }));
                      }}
                      placeholder="e.g. 50000"
                      required
                    />
                    <Select
                      label="Online Mode *"
                      searchable={false}
                      value={recordForm.onlineMode}
                      onChange={(e) =>
                        setRecordForm((prev) => ({
                          ...prev,
                          onlineMode: e.target.value as "Bank Transfer" | "UPI",
                        }))
                      }
                      options={[
                        { label: "Bank Transfer", value: "Bank Transfer" },
                        { label: "UPI", value: "UPI" },
                      ]}
                    />
                  </div>
                  {splitCashNum > 0 && (
                    <CashDenominationInput
                      value={cashDenominations}
                      onChange={setCashDenominations}
                      targetAmount={splitCashNum}
                      direction="out"
                      heading="Cash Part Denominations"
                      helperText={`Count notes for the ${formatINR(splitCashNum)} cash disbursement.`}
                    />
                  )}
                </div>
              )}

              <Input
                label="Transaction ID / UTR / Voucher Reference (Optional)"
                placeholder="e.g. UTR123456789 or voucher reference (can be added/edited later)"
                value={recordForm.transactionId}
                onChange={(e) => setRecordForm({ ...recordForm, transactionId: e.target.value })}
              />

              <Input
                label="Remarks (Optional)"
                placeholder="Any notes for society register"
                value={recordForm.remarks}
                onChange={(e) => setRecordForm({ ...recordForm, remarks: e.target.value })}
              />

              {!isSplitMode && (
                <PaymentModeDetailsInput
                  mode={normalizedModeForDetails}
                  value={paymentDetails}
                  onChange={setPaymentDetails}
                  cashDenominations={cashDenominations}
                  onCashDenominationsChange={setCashDenominations}
                  targetAmount={Number(recordForm.disbursedAmount) || 0}
                  direction="out"
                  hideTransactionId
                />
              )}
              {isSplitMode && (
                <PaymentModeDetailsInput
                  mode={recordForm.onlineMode}
                  value={paymentDetails}
                  onChange={setPaymentDetails}
                  cashDenominations={cashDenominations}
                  onCashDenominationsChange={setCashDenominations}
                  targetAmount={splitOnlineNum}
                  direction="out"
                  hideTransactionId
                />
              )}
            </form>
          )}
        </Modal>

        {/* Recorded Confirmation & PDF Voucher Modal */}
        <Modal
          isOpen={!!receiptLoan}
          onClose={() => setReceiptLoan(null)}
          title="Disbursement Recorded"
          subtitle="Saved to society disbursement register"
          icon={<CheckCircle2 className="h-5 w-5" />}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setReceiptLoan(null)}>
                Close
              </Button>
              {isBackendSession && receiptLoan && (receiptLoan.goldLoanId || receiptLoan.id) && (
                <Button
                  variant="outline"
                  icon={<FileText className="h-4 w-4" />}
                  onClick={async () => {
                    try {
                      await openGoldLoanAgreementPrintPack(
                        receiptLoan.goldLoanId || receiptLoan.id
                      );
                    } catch (err) {
                      addToast({
                        type: "error",
                        message:
                          err instanceof Error ? err.message : "Failed to open 5-Page Pledge PDF",
                      });
                    }
                  }}
                >
                  5-Page Pledge PDF
                </Button>
              )}
              <Button
                icon={<Download className="h-4 w-4" />}
                onClick={async () => {
                  if (!receiptLoan) return;
                  await exportDisbursementVoucherPdf(receiptLoan);
                  addToast({ type: "success", message: `Downloaded ${receiptLoan.loanNo} Voucher PDF` });
                }}
              >
                Download Voucher PDF
              </Button>
            </>
          }
        >
          {receiptLoan && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-1.5">
                <p className="text-emerald-800 font-extrabold uppercase tracking-wider text-[11px]">
                  Disbursement Saved
                </p>
                <p className="text-2xl font-extrabold text-emerald-700">
                  {formatINR(receiptLoan.disbursedAmount ?? receiptLoan.netDisbursementAmount)}
                </p>
                <p className="text-neutral-700 font-semibold">
                  Paid to {receiptLoan.paidToName || receiptLoan.memberName} ({receiptLoan.loanNo})
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-neutral-50 border border-border-light">
                  <dt className="text-neutral-500">Mode</dt>
                  <dd className="font-bold text-neutral-900 mt-0.5">{receiptLoan.payoutMethod}</dd>
                </div>
                <div className="p-2.5 rounded-xl bg-neutral-50 border border-border-light">
                  <dt className="text-neutral-500">Transaction ID</dt>
                  <dd className="font-mono font-bold text-primary-700 mt-0.5">{receiptLoan.utrReference || "—"}</dd>
                </div>
              </dl>
            </div>
          )}
        </Modal>

        {/* Edit Transaction ID Only Modal (Cashier) */}
        <Modal
          isOpen={Boolean(editTxnTarget)}
          onClose={() => {
            if (!isSavingTxn) setEditTxnTarget(null);
          }}
          title={editTxnTarget ? `Edit Transaction ID — ${editTxnTarget.loanNo}` : "Edit Transaction ID"}
          subtitle={
            editTxnTarget
              ? `${editTxnTarget.memberName} • ${formatINR(editTxnTarget.disbursedAmount ?? editTxnTarget.netDisbursementAmount)}`
              : ""
          }
          size="sm"
          footer={
            <>
              <Button variant="outline" disabled={isSavingTxn} onClick={() => setEditTxnTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={isSavingTxn}
                onClick={async () => {
                  if (!editTxnTarget?.disbursementId || isSavingTxn) return;
                  setIsSavingTxn(true);
                  try {
                    const updated = await tarkaApi.updateDisbursementTransactionId(
                      editTxnTarget.disbursementId,
                      editTxnDraft.trim()
                    );
                    const mapped = mapBackendDisbursement(updated);
                    setRecords((prev) => prev.map((r) => (r.id === mapped.id ? mapped : r)));
                    setEditTxnTarget(null);
                    addToast({ type: "success", message: "Transaction ID updated" });
                  } catch (err) {
                    addToast({
                      type: "error",
                      message: err instanceof Error ? err.message : "Failed to update Transaction ID",
                    });
                  } finally {
                    setIsSavingTxn(false);
                  }
                }}
              >
                Save Transaction ID
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Input
              label="Transaction ID / UTR / Voucher Reference"
              placeholder="e.g. UTR123456789 or voucher reference"
              value={editTxnDraft}
              onChange={(e) => setEditTxnDraft(e.target.value)}
            />
            <p className="text-[11px] text-neutral-500">
              Only the Transaction ID / reference number is updated; amount and payment mode remain unchanged.
            </p>
          </div>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
