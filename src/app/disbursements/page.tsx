"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Loader2,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  Table,
  Tabs,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { LEDGER_STORAGE_KEY, toIsoDate } from "@/lib/ledgerMeta";
import { MOCK_DISBURSEMENTS, MOCK_LEDGER } from "@/lib/mockData";
import {
  exportDisbursementVoucherPdf,
  exportToCsv,
  exportToExcel,
  exportToPdf,
  type ExportColumn,
} from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { DisbursementMethod, LedgerEntryRecord, LoanDisbursementRecord } from "@/types";

const DISBURSEMENTS_STORAGE_KEY = "tarka_disbursements_v1";

interface MethodMeta {
  id: DisbursementMethod;
  label: string;
  hint: string;
  icon: React.ReactNode;
}

const PAYOUT_METHODS: MethodMeta[] = [
  { id: "IMPS", label: "IMPS", hint: "Instant • up to ₹5L", icon: <Building2 className="h-4 w-4" /> },
  { id: "NEFT", label: "NEFT", hint: "Bank Transfer", icon: <Landmark className="h-4 w-4" /> },
  { id: "RTGS", label: "RTGS", hint: "₹2 Lakh & above", icon: <ShieldCheck className="h-4 w-4" /> },
  { id: "UPI", label: "UPI", hint: "Instant VPA", icon: <Smartphone className="h-4 w-4" /> },
  { id: "Cash", label: "Cash Counter", hint: "Branch payout", icon: <Wallet className="h-4 w-4" /> },
  { id: "Cheque", label: "Cheque", hint: "Issued cheque", icon: <FileText className="h-4 w-4" /> },
];

export default function LoanDisbursementPage() {
  const { user, can } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const [records, setRecords] = useState<LoanDisbursementRecord[]>(MOCK_DISBURSEMENTS);
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");
  const [search, setSearch] = useState("");
  const [selectedLoan, setSelectedLoan] = useState<LoanDisbursementRecord | null>(null);
  const [receiptLoan, setReceiptLoan] = useState<LoanDisbursementRecord | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const [method, setMethod] = useState<DisbursementMethod>("IMPS");
  const [bankForm, setBankForm] = useState({
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    confirmAccountNumber: "",
    ifscCode: "",
    upiId: "",
    chequeNumber: "",
    utrReference: "",
    verifiedCheck: false,
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DISBURSEMENTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((item: LoanDisbursementRecord) => item.id));
          const unseenSeedRecords = MOCK_DISBURSEMENTS.filter((item) => !existingIds.has(item.id));
          if (unseenSeedRecords.length > 0) {
            const merged = [...parsed, ...unseenSeedRecords];
            setRecords(merged);
            localStorage.setItem(DISBURSEMENTS_STORAGE_KEY, JSON.stringify(merged));
          } else {
            setRecords(parsed);
          }
        }
      }
    } catch {
      // fallback to defaults
    }
  }, []);

  const persistRecords = (next: LoanDisbursementRecord[]) => {
    setRecords(next);
    localStorage.setItem(DISBURSEMENTS_STORAGE_KEY, JSON.stringify(next));
  };

  const openDisburseModal = (loan: LoanDisbursementRecord) => {
    setIsProcessing(false);
    setSelectedLoan(loan);
    const defaultMethod: DisbursementMethod =
      loan.netDisbursementAmount >= 200000 ? "RTGS" : "IMPS";
    setMethod(defaultMethod);
    setBankForm({
      accountHolderName: loan.accountHolderName || loan.memberName,
      bankName: loan.bankName || "",
      accountNumber: loan.accountNumber || "",
      confirmAccountNumber: loan.accountNumber || "",
      ifscCode: loan.ifscCode || "",
      upiId: "",
      chequeNumber: "",
      utrReference: `${defaultMethod}${Date.now().toString().slice(-8)}`,
      verifiedCheck: false,
    });
  };

  const handleMethodChange = (nextMethod: DisbursementMethod) => {
    setMethod(nextMethod);
    setBankForm((prev) => ({
      ...prev,
      utrReference: `${nextMethod}${Date.now().toString().slice(-8)}`,
    }));
  };

  const isBankRail = method === "IMPS" || method === "NEFT" || method === "RTGS";
  const isRtgsInvalid = Boolean(selectedLoan && method === "RTGS" && selectedLoan.netDisbursementAmount < 200000);
  const isImpsInvalid = Boolean(selectedLoan && method === "IMPS" && selectedLoan.netDisbursementAmount > 500000);

  const handleConfirmDisburse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan || isProcessing) return;

    if (isRtgsInvalid) {
      addToast({ type: "error", message: "RTGS requires a minimum payout of ₹2,00,000. Use IMPS or NEFT instead." });
      return;
    }
    if (isImpsInvalid) {
      addToast({ type: "error", message: "IMPS is limited to ₹5,00,000. Use RTGS or NEFT instead." });
      return;
    }

    if (isBankRail) {
      if (!bankForm.accountHolderName.trim() || !bankForm.bankName.trim()) {
        addToast({ type: "error", message: "Please enter Account Holder Name and Bank Name" });
        return;
      }
      if (!bankForm.accountNumber.trim() || bankForm.accountNumber.trim() !== bankForm.confirmAccountNumber.trim()) {
        addToast({ type: "error", message: "Account Number and Confirm Account Number must match" });
        return;
      }
      const cleanIfsc = bankForm.ifscCode.trim().toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
        addToast({ type: "error", message: "Please enter a valid 11-character IFSC code (e.g. SBIN0004412)" });
        return;
      }
    }

    if (method === "UPI" && !bankForm.upiId.trim().includes("@")) {
      addToast({ type: "error", message: "Please enter a valid UPI ID (e.g. member@oksbi)" });
      return;
    }

    if (method === "Cheque" && !bankForm.chequeNumber.trim()) {
      addToast({ type: "error", message: "Please enter Cheque Number" });
      return;
    }

    if (!bankForm.verifiedCheck) {
      addToast({ type: "error", message: "Please confirm member & payout verification checkbox" });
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
      payoutMethod: method,
      accountHolderName: isBankRail ? bankForm.accountHolderName.trim() : selectedLoan.memberName,
      bankName: isBankRail ? bankForm.bankName.trim() : undefined,
      accountNumber: isBankRail ? bankForm.accountNumber.trim() : undefined,
      ifscCode: isBankRail ? bankForm.ifscCode.trim().toUpperCase() : undefined,
      upiId: method === "UPI" ? bankForm.upiId.trim() : undefined,
      chequeNumber: method === "Cheque" ? bankForm.chequeNumber.trim() : undefined,
      utrReference: bankForm.utrReference.trim() || `${method}-${Date.now().toString().slice(-6)}`,
      disbursedAt: nowLabel,
      disbursedBy: user?.fullName || "Cashier",
    };

    setIsProcessing(true);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      persistRecords(records.map((r) => (r.id === updatedLoan.id ? updatedLoan : r)));

      // Sync Money Out (Debit) entry into Gold Loan Book in localStorage
      try {
        const savedLedger = localStorage.getItem(LEDGER_STORAGE_KEY);
        const currentLedger: LedgerEntryRecord[] = savedLedger ? JSON.parse(savedLedger) : MOCK_LEDGER;
        const newLedgerEntry: LedgerEntryRecord = {
          id: `led-${Date.now()}`,
          voucherNo: `VCH-2026-${991 + currentLedger.length}`,
          date: toIsoDate(new Date()),
          ledgerCategory: "gold_loan",
          accountHead: "Gold Loan Principal Disbursed",
          subLedger: updatedLoan.loanNo,
          particulars: `Disbursed via ${updatedLoan.payoutMethod} (${updatedLoan.utrReference}) — ${updatedLoan.memberName}`,
          type: "Debit",
          amount: updatedLoan.netDisbursementAmount,
          branch: "Tarka Main Office",
        };
        localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify([newLedgerEntry, ...currentLedger]));
      } catch {
        // ignore storage sync failure
      }

      setIsProcessing(false);
      setSelectedLoan(null);
      setReceiptLoan(updatedLoan);
      addToast({
        type: "success",
        message: `Disbursed ${formatINR(updatedLoan.netDisbursementAmount)} to ${updatedLoan.memberName} via ${updatedLoan.payoutMethod}`,
      });
    }, 1000);
  };

  const q = search.trim().toLowerCase();

  const pendingList = useMemo(
    () =>
      records.filter(
        (r) =>
          r.status === "Pending Disbursement" &&
          (!q ||
            r.loanNo.toLowerCase().includes(q) ||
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
            r.memberName.toLowerCase().includes(q) ||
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
    .reduce((sum, r) => sum + r.netDisbursementAmount, 0);

  const canProcess = can("disbursements:process");

  const pendingColumns: TableColumn<LoanDisbursementRecord>[] = [
    {
      key: "loanNo",
      header: "Loan No",
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "memberName",
      header: "Customer",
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
      header: "Scheme & Approval",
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
      header: "Amount to Disburse",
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
      header: "Status",
      render: () => (
        <Badge dot variant="warning">
          Ready to Disburse
        </Badge>
      ),
    },
    {
      key: "id",
      header: "Action",
      render: (_, row) => (
        <Button
          size="sm"
          disabled={!canProcess}
          icon={<Banknote className="h-3.5 w-3.5" />}
          onClick={() => openDisburseModal(row)}
        >
          Disburse
        </Button>
      ),
    },
  ];

  const historyColumns: TableColumn<LoanDisbursementRecord>[] = [
    {
      key: "loanNo",
      header: "Loan No",
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "memberName",
      header: "Customer",
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{row.memberName}</p>
          <p className="text-xs text-neutral-500">{row.memberId}</p>
        </div>
      ),
    },
    {
      key: "netDisbursementAmount",
      header: "Disbursed",
      render: (v) => <span className="font-extrabold text-neutral-900">{formatINR(Number(v))}</span>,
    },
    {
      key: "payoutMethod",
      header: "Method",
      render: (v) => <Badge variant="info">{String(v || "-")}</Badge>,
    },
    {
      key: "utrReference",
      header: "Destination & Reference",
      render: (_, row) => (
        <div className="text-xs">
          <p className="font-semibold text-neutral-800">
            {row.payoutMethod === "UPI"
              ? row.upiId
              : row.payoutMethod === "Cash"
              ? "Cash Counter"
              : row.payoutMethod === "Cheque"
              ? `Cheque #${row.chequeNumber}`
              : `${row.bankName || "Bank"} • ${row.accountNumber || ""}`}
          </p>
          <p className="font-mono text-[11px] text-neutral-500">Ref: {row.utrReference || "-"}</p>
        </div>
      ),
    },
    {
      key: "disbursedAt",
      header: "Disbursed On",
      render: (_, row) => (
        <div className="text-xs">
          <p className="font-medium text-neutral-800">{row.disbursedAt || "-"}</p>
          <p className="text-neutral-500">By {row.disbursedBy || "-"}</p>
        </div>
      ),
    },
    {
      key: "id",
      header: "Voucher",
      render: (_, row) => (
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
      ),
    },
  ];

  const kpis = [
    {
      label: "Pending Disbursements",
      value: String(records.filter((r) => r.status === "Pending Disbursement").length),
      sub: "Sanctioned loans awaiting payout",
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Clock className="h-4 w-4" />,
    },
    {
      label: "Total Amount to Disburse",
      value: formatINR(pendingTotalAmount),
      sub: "Net payable across pending queue",
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-primary-700",
      icon: <Banknote className="h-4 w-4" />,
    },
    {
      label: "Disbursed Volume",
      value: formatINR(disbursedTotalAmount),
      sub: `${records.filter((r) => r.status === "Disbursed").length} completed payouts`,
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
  ];

  const handleExport = async (format: "pdf" | "excel" | "csv") => {
    const isHistory = activeTab === "history";
    const list = isHistory ? historyList : pendingList;
    const filename = isHistory ? "tarka-disbursed-loans" : "tarka-pending-disbursements";
    const title = isHistory ? "Completed Loan Disbursements" : "Pending Loan Disbursement Queue";
    const columns: ExportColumn[] = isHistory
      ? [
          { header: "Loan No", key: "loanNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Customer", key: "memberName" },
          { header: "Disbursed Amount", key: "netDisbursementAmount" },
          { header: "Method", key: "payoutMethod" },
          { header: "UTR / Ref", key: "utrReference" },
          { header: "Disbursed On", key: "disbursedAt" },
          { header: "Disbursed By", key: "disbursedBy" },
        ]
      : [
          { header: "Loan No", key: "loanNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Customer", key: "memberName" },
          { header: "Scheme", key: "schemeName" },
          { header: "Sanctioned", key: "sanctionedAmount" },
          { header: "Net to Disburse", key: "netDisbursementAmount" },
          { header: "Approved Date", key: "approvedDate" },
          { header: "Status", key: "status" },
        ];

    const rows = list.map((r) => ({ ...r }));
    if (format === "pdf") await exportToPdf(filename, title, columns, rows);
    if (format === "excel") exportToExcel(filename, isHistory ? "Disbursed" : "Pending Queue", columns, rows);
    if (format === "csv") exportToCsv(filename, columns, rows);
    addToast({ type: "success", message: `Exported ${title} as ${format.toUpperCase()}` });
  };

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Hero Header */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("nav.disbursements", "Loan Disbursement") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">Loan Disbursement Desk</h1>
            <p className="text-sm text-blue-100">
              Select a sanctioned customer loan, choose IMPS / NEFT / RTGS / UPI / Cash, enter bank details, and disburse.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold"
              icon={<FileText className="h-4 w-4" />}
              onClick={() => handleExport("pdf")}
            >
              Export PDF
            </Button>
            <Button
              size="sm"
              className="bg-emerald-500 text-white hover:bg-emerald-600 font-bold"
              icon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => handleExport("excel")}
            >
              Export Excel
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
              icon={<Download className="h-4 w-4" />}
              onClick={() => handleExport("csv")}
            >
              Export CSV
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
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

        {/* Search */}
        <Card className="rounded-2xl">
          <Input
            placeholder="Search by loan number, customer name, TUC ID, or UTR reference..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        {/* Tabs */}
        <Card className="rounded-2xl">
          <Tabs
            activeTab={activeTab}
            onChange={(tabId) => setActiveTab(tabId as "pending" | "history")}
            tabs={[
              {
                id: "pending",
                label: "Pending Payout Queue",
                badge: pendingList.length,
                content: (
                  <div className="pt-2">
                    <Table
                      data={pendingList}
                      columns={pendingColumns}
                      emptyMessage="All sanctioned loans have been disbursed"
                    />
                  </div>
                ),
              },
              {
                id: "history",
                label: "Disbursed History",
                badge: historyList.length,
                content: (
                  <div className="pt-2">
                    <Table
                      data={historyList}
                      columns={historyColumns}
                      emptyMessage="No disbursements completed yet"
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>

        {/* Disbursement Process Modal */}
        <Modal
          isOpen={!!selectedLoan}
          onClose={() => {
            if (!isProcessing) setSelectedLoan(null);
          }}
          title={
            isProcessing
              ? "Processing Loan Disbursement"
              : selectedLoan
              ? `Disburse Loan — ${selectedLoan.loanNo}`
              : "Disburse Loan"
          }
          subtitle={
            selectedLoan ? `${selectedLoan.memberName} (${selectedLoan.memberId}) • ${selectedLoan.schemeName}` : ""
          }
          icon={isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Banknote className="h-5 w-5" />}
          size="lg"
          footer={
            isProcessing ? undefined : (
              <>
                <Button variant="outline" onClick={() => setSelectedLoan(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  form="disburse-loan-form"
                  variant="success"
                  disabled={isRtgsInvalid || isImpsInvalid}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                >
                  {selectedLoan ? `Confirm & Disburse ${formatINR(selectedLoan.netDisbursementAmount)}` : "Disburse"}
                </Button>
              </>
            )
          }
        >
          {selectedLoan && isProcessing ? (
            <div className="py-12 px-4 flex flex-col items-center justify-center text-center space-y-5">
              <div className="relative flex items-center justify-center">
                <span className="absolute h-24 w-24 rounded-full bg-primary-500/20 animate-tarka-ripple" />
                <div className="relative h-20 w-20 rounded-full bg-gradient-to-br from-primary-600 to-emerald-600 text-white flex items-center justify-center shadow-lg">
                  <Loader2 className="h-9 w-9 animate-spin" />
                </div>
              </div>
              <div className="space-y-1.5 max-w-sm">
                <h3 className="text-lg font-extrabold text-neutral-900">
                  Initiating {method} Transfer...
                </h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Disbursing{" "}
                  <span className="font-bold text-emerald-700">
                    {formatINR(selectedLoan.netDisbursementAmount)}
                  </span>{" "}
                  to <span className="font-semibold text-neutral-900">{selectedLoan.memberName}</span> and posting
                  voucher to Gold Loan Ledger.
                </p>
              </div>
              <div className="w-full max-w-xs space-y-2">
                <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden border border-border-light">
                  <div className="h-full rounded-full bg-gradient-to-r from-primary-600 to-emerald-500 animate-tarka-progress" />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-500">
                  <span>Verifying payout rail</span>
                  <span className="text-emerald-700 font-mono">{bankForm.utrReference}</span>
                </div>
              </div>
            </div>
          ) : (
            selectedLoan && (
              <form id="disburse-loan-form" onSubmit={handleConfirmDisburse} className="space-y-3.5">
                {/* Locked Sanctioned vs Net Disbursement Strip */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-neutral-500 block">Sanctioned Amount</span>
                  <span className="text-sm font-bold text-neutral-900">
                    {formatINR(selectedLoan.sanctionedAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Processing Fee</span>
                  <span className="text-sm font-bold text-neutral-800">
                    -{formatINR(selectedLoan.processingFee)}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-emerald-800 font-semibold block">Net Amount to Disburse</span>
                  <span className="text-lg font-extrabold text-emerald-700">
                    {formatINR(selectedLoan.netDisbursementAmount)}
                  </span>
                </div>
              </div>

              {/* Step 1: Select Payout Method */}
              <div className="space-y-2">
                <span className="block text-xs font-bold uppercase tracking-wider text-neutral-700">
                  1. Choose Disbursement Method *
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {PAYOUT_METHODS.map((pm) => {
                    const active = method === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => handleMethodChange(pm.id)}
                        className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "bg-blue-50 border-primary-600 ring-2 ring-primary-500/15"
                            : "bg-white border-border hover:bg-neutral-50"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? "bg-primary-600 text-white" : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          {pm.icon}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-neutral-900">{pm.label}</p>
                          <p className="text-[11px] text-neutral-500 truncate">{pm.hint}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(isRtgsInvalid || isImpsInvalid) && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 flex items-center gap-2.5 text-xs text-rose-800 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    {isRtgsInvalid
                      ? "RTGS is only allowed for ₹2,00,000 or more. Please choose IMPS or NEFT."
                      : "IMPS is limited to ₹5,00,000. Please choose RTGS or NEFT."}
                  </span>
                </div>
              )}

              {/* Step 2: Adaptive Payout / Bank Details */}
              <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4 space-y-3.5">
                <span className="block text-xs font-bold uppercase tracking-wider text-neutral-700">
                  2. {isBankRail ? "Customer Bank Details" : `${method} Payout Details`}
                </span>

                {isBankRail && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Account Holder Name *"
                      value={bankForm.accountHolderName}
                      onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
                      required
                    />
                    <Input
                      label="Bank Name *"
                      placeholder="e.g. State Bank of India"
                      value={bankForm.bankName}
                      onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                      required
                    />
                    <Input
                      label="Account Number *"
                      placeholder="Enter bank account number"
                      value={bankForm.accountNumber}
                      onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                      required
                    />
                    <Input
                      label="Confirm Account Number *"
                      placeholder="Re-enter account number"
                      value={bankForm.confirmAccountNumber}
                      onChange={(e) => setBankForm({ ...bankForm, confirmAccountNumber: e.target.value })}
                      error={
                        bankForm.confirmAccountNumber &&
                        bankForm.accountNumber !== bankForm.confirmAccountNumber
                          ? "Account numbers do not match"
                          : undefined
                      }
                      required
                    />
                    <Input
                      label="IFSC Code *"
                      placeholder="e.g. SBIN0004412"
                      value={bankForm.ifscCode}
                      onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })}
                      required
                    />
                    <Input
                      label={`${method} UTR / Reference No`}
                      value={bankForm.utrReference}
                      onChange={(e) => setBankForm({ ...bankForm, utrReference: e.target.value })}
                    />
                  </div>
                )}

                {method === "UPI" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Customer UPI ID (VPA) *"
                      placeholder="e.g. kavita@oksbi"
                      value={bankForm.upiId}
                      onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                      required
                    />
                    <Input
                      label="UPI Reference No"
                      value={bankForm.utrReference}
                      onChange={(e) => setBankForm({ ...bankForm, utrReference: e.target.value })}
                    />
                  </div>
                )}

                {method === "Cash" && (
                  <div className="space-y-3">
                    <Input
                      label="Cash Counter Voucher Ref *"
                      value={bankForm.utrReference}
                      onChange={(e) => setBankForm({ ...bankForm, utrReference: e.target.value })}
                      required
                    />
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      Collect signed cash receipt from member and verify photo ID before handing over cash.
                    </p>
                  </div>
                )}

                {method === "Cheque" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Cheque Number *"
                      placeholder="e.g. 482910"
                      value={bankForm.chequeNumber}
                      onChange={(e) => setBankForm({ ...bankForm, chequeNumber: e.target.value })}
                      required
                    />
                    <Input
                      label="Bank / Voucher Ref"
                      value={bankForm.utrReference}
                      onChange={(e) => setBankForm({ ...bankForm, utrReference: e.target.value })}
                    />
                  </div>
                )}
              </div>

              {/* Step 3: Final Maker Confirmation */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankForm.verifiedCheck}
                  onChange={(e) => setBankForm({ ...bankForm, verifiedCheck: e.target.checked })}
                  className="h-4 w-4 mt-0.5 rounded text-primary-600 focus:ring-primary-500"
                />
                <span className="text-xs font-semibold text-neutral-800 leading-relaxed">
                  I have verified {selectedLoan.memberName}&apos;s identity, payout details, and confirm disbursing{" "}
                  <strong className="text-emerald-700">{formatINR(selectedLoan.netDisbursementAmount)}</strong> via{" "}
                  <strong>{method}</strong>.
                </span>
              </label>
            </form>
            )
          )}
        </Modal>

        {/* Disbursement Success & Instant PDF Voucher Modal */}
        <Modal
          isOpen={!!receiptLoan}
          onClose={() => setReceiptLoan(null)}
          title="Disbursement Completed"
          subtitle="Payout recorded and posted to Gold Loan Ledger"
          icon={<CheckCircle2 className="h-5 w-5" />}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setReceiptLoan(null)}>
                Close
              </Button>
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
              <div className="rounded-2xl bg-gradient-to-b from-emerald-50 to-white border border-emerald-200 p-5 text-center space-y-2">
                <div className="relative mx-auto w-16 h-16 flex items-center justify-center mb-1">
                  <span className="absolute inset-0 rounded-full bg-emerald-400/25 animate-tarka-ripple" />
                  <div className="relative h-14 w-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/25 animate-tarka-pop">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      className="h-7 w-7 stroke-white"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 13l4 4L19 7" className="animate-tarka-check-draw" />
                    </svg>
                  </div>
                </div>
                <p className="text-emerald-800 font-extrabold uppercase tracking-wider text-[11px]">
                  Payment Disbursed Successfully
                </p>
                <p className="text-2xl font-extrabold text-emerald-700">
                  {formatINR(receiptLoan.netDisbursementAmount)}
                </p>
                <p className="text-neutral-600 font-medium">
                  {receiptLoan.memberName} ({receiptLoan.loanNo})
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-neutral-50 border border-border-light">
                  <dt className="text-neutral-500">Method</dt>
                  <dd className="font-bold text-neutral-900 mt-0.5">{receiptLoan.payoutMethod}</dd>
                </div>
                <div className="p-2.5 rounded-xl bg-neutral-50 border border-border-light">
                  <dt className="text-neutral-500">Reference / UTR</dt>
                  <dd className="font-mono font-bold text-primary-700 mt-0.5">{receiptLoan.utrReference}</dd>
                </div>
              </dl>
            </div>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
}
