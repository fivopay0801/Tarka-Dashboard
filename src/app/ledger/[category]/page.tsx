"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  buildPaymentDetailsPayload,
  Button,
  Card,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  formatDenominationParts,
  INR_DENOMINATIONS,
  Input,
  isPaymentModeValid,
  Modal,
  PageLoader,
  PAYMENT_MODE_OPTIONS,
  PaymentModeDetailsInput,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  ACCOUNT_HEAD_OPTIONS,
  CATEGORY_LABEL_MAP,
  getPresetRange,
  LEDGER_TILES,
  toIsoDate,
  type LedgerTileId,
} from "@/lib/ledgerMeta";
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from "@/lib/reportExport";
import { mapBackendLedgerEntry, tarkaApi } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CashDenominationsPayload,
  LedgerCategory,
  LedgerEntryRecord,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

const EXPORT_COLS: ExportColumn[] = [
  { header: "Voucher No", key: "voucherNo" },
  { header: "Date", key: "date" },
  { header: "Book", key: "ledgerCategoryLabel" },
  { header: "Account", key: "accountHead" },
  { header: "Reference", key: "subLedger" },
  { header: "Details", key: "particulars" },
  { header: "Type", key: "type" },
  { header: "Amount", key: "amount" },
];

export default function LedgerCategoryDetailPage() {
  const params = useParams<{ category: string }>();
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const tileId: LedgerTileId =
    LEDGER_TILES.some((tile) => tile.id === params.category) ? (params.category as LedgerTileId) : "all";
  const tileMeta = LEDGER_TILES.find((tile) => tile.id === tileId) || LEDGER_TILES[0];
  const isDenominationsBook = tileId === "denominations";
  const defaultVoucherCategory: LedgerCategory =
    tileId === "all" || isDenominationsBook ? "cash_bank" : tileId;

  const [entries, setEntries] = useState<LedgerEntryRecord[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [entryTypeFilter, setEntryTypeFilter] = useState<"all" | "Credit" | "Debit">("all");
  const [search, setSearch] = useState("");
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notePreviewEntry, setNotePreviewEntry] = useState<LedgerEntryRecord | null>(null);

  const [form, setForm] = useState({
    ledgerCategory: defaultVoucherCategory,
    accountHead: ACCOUNT_HEAD_OPTIONS[defaultVoucherCategory][0],
    date: toIsoDate(new Date()),
    subLedger: "",
    particulars: "",
    type: "Credit" as "Credit" | "Debit",
    amount: "",
    branch: "Tarka Urban Co-op Credit Society - Main Branch",
    paymentMode: (isDenominationsBook ? "Cash" : "Bank Transfer") as PaymentMode,
  });
  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );

  useEffect(() => {
    try {
      const query = new URLSearchParams(window.location.search);
      const qFrom = query.get("from") || "";
      const qTo = query.get("to") || "";
      if (qFrom) setFromDate(qFrom);
      if (qTo) setToDate(qTo);
    } catch {
      // ignore invalid query
    }

    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    tarkaApi
      .getLedger(tileId !== "all" ? { category: tileId } : undefined)
      .then((res) => {
        if (!cancelled) setEntries(res.entries.map(mapBackendLedgerEntry));
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load ledger entries",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, tileId, addToast]);

  const persistEntries = (next: LedgerEntryRecord[]) => {
    setEntries(next);
  };

  const applyDatePreset = (preset: "all" | "today" | "7d" | "month") => {
    const range = getPresetRange(preset);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const handleCategoryChangeInForm = (cat: LedgerCategory) => {
    setForm((prev) => ({
      ...prev,
      ledgerCategory: cat,
      accountHead: ACCOUNT_HEAD_OPTIONS[cat][0],
    }));
  };

  const handleAddVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const numericAmount = Number(form.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      addToast({ type: "error", message: "Please enter a valid amount greater than 0" });
      return;
    }

    const isCashMode = form.paymentMode === "Cash";
    if (!isPaymentModeValid(form.paymentMode, paymentDetails, cashDenominations, numericAmount)) {
      addToast({
        type: "error",
        message: isCashMode
          ? `Cash denominations total (${formatINR(cashDenominations.total)}) must match entry amount (${formatINR(numericAmount)})`
          : `Please complete all required ${form.paymentMode} payment details`,
      });
      return;
    }

    if (isCashMode && !Number.isInteger(numericAmount)) {
      addToast({ type: "error", message: "Cash entries must be whole rupee amounts" });
      return;
    }

    if (isBackendSession) {
      setIsSubmitting(true);
      try {
        const created = await tarkaApi.createLedgerEntry({
          entry_date: form.date || toIsoDate(new Date()),
          ledger_category: form.ledgerCategory,
          account_head: form.accountHead,
          sub_ledger: form.subLedger.trim() || "-",
          particulars: form.particulars.trim() || "Manual entry",
          type: form.type,
          amount: numericAmount,
          branch: form.branch,
          payment_mode: form.paymentMode,
          cash_denominations: isCashMode ? cashDenominations : undefined,
          payment_details: buildPaymentDetailsPayload(form.paymentMode, paymentDetails),
        });
        const mapped = mapBackendLedgerEntry(created);
        if (
          tileId === "all" ||
          (isDenominationsBook && mapped.paymentMode === "Cash") ||
          mapped.ledgerCategory === tileId
        ) {
          setEntries((prev) => [mapped, ...prev]);
        }
        setVoucherOpen(false);
        setCashDenominations(createEmptyDenominations());
        setPaymentDetails(createEmptyPaymentDetails());
        setForm((prev) => ({
          ...prev,
          subLedger: "",
          particulars: "",
          amount: "",
        }));
        addToast({
          type: "success",
          message: `Entry ${mapped.voucherNo} saved in ${CATEGORY_LABEL_MAP[mapped.ledgerCategory]}`,
        });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to post ledger voucher",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const created: LedgerEntryRecord = {
      id: `led-${Date.now()}`,
      voucherNo: `VCH-2026-${991 + entries.length}`,
      date: form.date || toIsoDate(new Date()),
      ledgerCategory: form.ledgerCategory,
      accountHead: form.accountHead,
      subLedger: form.subLedger.trim() || "-",
      particulars: form.particulars.trim() || "Manual entry",
      type: form.type,
      amount: numericAmount,
      branch: form.branch,
    };

    persistEntries([created, ...entries]);
    setVoucherOpen(false);
    setForm((prev) => ({
      ...prev,
      subLedger: "",
      particulars: "",
      amount: "",
    }));
    addToast({
      type: "success",
      message: `Entry ${created.voucherNo} saved in ${CATEGORY_LABEL_MAP[created.ledgerCategory]}`,
    });
  };

  const categoryDateEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (isDenominationsBook) {
        if (entry.paymentMode !== "Cash" || !entry.cashDenominations) return false;
      } else if (tileId !== "all" && entry.ledgerCategory !== tileId) {
        return false;
      }
      if (fromDate && entry.date < fromDate) return false;
      if (toDate && entry.date > toDate) return false;
      return true;
    });
  }, [entries, tileId, isDenominationsBook, fromDate, toDate]);

  const drawerTotals = useMemo(() => {
    const summary: Record<number, { inCount: number; outCount: number; netCount: number }> = {};
    for (const d of INR_DENOMINATIONS) {
      summary[d] = { inCount: 0, outCount: 0, netCount: 0 };
    }
    const seenRefs = new Set<string>();
    for (const entry of categoryDateEntries) {
      const rawDenom = entry.cashDenominations as unknown as
        | {
            notes?: Record<string, number>;
            counts?: Record<string, number>;
            change_returned?: Record<string, number>;
          }
        | null
        | undefined;
      const denomMap = rawDenom?.notes || rawDenom?.counts;
      const changeMap = rawDenom?.change_returned;
      if (entry.paymentMode !== "Cash" || !denomMap) continue;
      const rawEntry = entry as unknown as Record<string, unknown>;
      const refType = (rawEntry.referenceType || rawEntry.reference_type) as string | undefined;
      const refId = (rawEntry.referenceId || rawEntry.reference_id) as string | number | undefined;
      const refKey = refType && refId ? `${refType}:${refId}:${entry.type}` : null;
      if (refKey) {
        if (seenRefs.has(refKey)) continue;
        seenRefs.add(refKey);
      }
      for (const d of INR_DENOMINATIONS) {
        const rawVal = Math.floor(Number(denomMap[String(d)] || 0));
        if (rawVal > 0) {
          if (entry.type === "Credit") {
            summary[d].inCount += rawVal;
            summary[d].netCount += rawVal;
          } else {
            summary[d].outCount += rawVal;
            summary[d].netCount -= rawVal;
          }
        } else if (rawVal < 0) {
          const absVal = Math.abs(rawVal);
          summary[d].outCount += absVal;
          summary[d].netCount -= absVal;
        }
        if (changeMap) {
          const chg = Math.max(0, Math.floor(Number(changeMap[String(d)] || 0)));
          if (chg > 0) {
            summary[d].outCount += chg;
            summary[d].netCount -= chg;
          }
        }
      }
    }
    return summary;
  }, [categoryDateEntries]);

  const categoryTotals = useMemo(() => {
    const totalCredits = categoryDateEntries
      .filter((e) => e.type === "Credit")
      .reduce((sum, e) => sum + e.amount, 0);
    const totalDebits = categoryDateEntries
      .filter((e) => e.type === "Debit")
      .reduce((sum, e) => sum + e.amount, 0);
    return {
      count: categoryDateEntries.length,
      totalCredits,
      totalDebits,
      netBalance: totalCredits - totalDebits,
    };
  }, [categoryDateEntries]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categoryDateEntries.filter((entry) => {
      if (entryTypeFilter !== "all" && entry.type !== entryTypeFilter) return false;
      if (!q) return true;
      return (
        entry.voucherNo.toLowerCase().includes(q) ||
        entry.accountHead.toLowerCase().includes(q) ||
        entry.subLedger.toLowerCase().includes(q) ||
        entry.particulars.toLowerCase().includes(q)
      );
    });
  }, [categoryDateEntries, entryTypeFilter, search]);

  const dateRangeLabel =
    fromDate && toDate
      ? `${formatDateIN(fromDate)} – ${formatDateIN(toDate)}`
      : fromDate
      ? `From ${formatDateIN(fromDate)}`
      : toDate
      ? `Up to ${formatDateIN(toDate)}`
      : t("ledger.allDates", "All Dates");

  const rowsForExport = visibleEntries.map((e) => ({
    ...e,
    ledgerCategoryLabel: CATEGORY_LABEL_MAP[e.ledgerCategory],
  }));

  const columns: TableColumn<LedgerEntryRecord>[] = [
    {
      key: "voucherNo",
      header: t("ledger.colEntryNo", "Entry No"),
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    { key: "date", header: t("ledger.colDate", "Date"), sortable: true, render: (v) => formatDateIN(String(v)) },
    ...(tileId === "all" || isDenominationsBook
      ? [
          {
            key: "ledgerCategory" as const,
            header: t("ledger.colBook", "Book"),
            render: (v: unknown) => (
              <Badge variant="neutral">{CATEGORY_LABEL_MAP[v as LedgerCategory] || String(v)}</Badge>
            ),
          },
        ]
      : []),
    {
      key: "accountHead",
      header: t("ledger.colAccount", "Account"),
      sortable: true,
      render: (v) => <span className="font-semibold text-neutral-900">{String(v)}</span>,
    },
    { key: "subLedger", header: t("ledger.colRefNo", "Ref No") },
    {
      key: "particulars",
      header: t("ledger.colDetails", "Details"),
      render: (v) => {
        const text = String(v || "");
        const match = text.match(/^(.*?)(Int\s+[\d,.]+,\s*Prin\s+[\d,.]+)(.*)$/i);
        if (!match) return text;
        const [, prefix, intPrin, suffix] = match;
        const parts = intPrin.split(",").map((s) => s.trim());
        return (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>{prefix}</span>
            {parts[0] && (
              <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">
                {parts[0]}
              </span>
            )}
            {parts[1] && (
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                {parts[1]}
              </span>
            )}
            {suffix && <span>{suffix}</span>}
          </span>
        );
      },
    },
    {
      key: "paymentMode",
      header: t("ledger.colMode", "Mode"),
      render: (v) => (
        <Badge variant={v === "Cash" ? "success" : "neutral"}>{v ? String(v) : "—"}</Badge>
      ),
    },
    {
      key: "type",
      header: t("ledger.colDirection", "Direction"),
      render: (v) => (
        <Badge dot variant={v === "Credit" ? "success" : "warning"}>
          {v === "Credit" ? "Money In" : "Money Out"}
        </Badge>
      ),
    },
    {
      key: "amount",
      header: t("ledger.colAmount", "Amount"),
      render: (v, row) => (
        <span className={`font-extrabold ${row.type === "Credit" ? "text-emerald-700" : "text-neutral-800"}`}>
          {formatINR(Number(v))}
        </span>
      ),
    },
    {
      key: "id",
      header: t("ledger.colNotes", "Notes"),
      render: (_, row) =>
        row.paymentMode === "Cash" && row.cashDenominations ? (
          <button
            type="button"
            title="View Cash Denominations"
            onClick={() => setNotePreviewEntry(row)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            Slip
          </button>
        ) : (
          <span className="text-xs text-neutral-400">—</span>
        ),
    },
  ];

  const goldLoanCreditSplit = useMemo(() => {
    if (params.category !== "gold_loan") return null;
    let interest = 0;
    let principal = 0;
    for (const e of visibleEntries) {
      if (e.type !== "Credit") continue;
      const head = (e.accountHead || "").toLowerCase();
      const details = e.particulars || "";
      if (head.includes("principal") || details.toLowerCase().includes("principal repayment")) {
        principal += e.amount;
      } else if (head.includes("interest")) {
        interest += e.amount;
      } else {
        const match = details.match(/Int\s+([\d,.]+),\s*Prin\s+([\d,.]+)/i);
        if (match) {
          interest += Number(match[1].replace(/,/g, "")) || 0;
          principal += Number(match[2].replace(/,/g, "")) || 0;
        } else {
          interest += e.amount;
        }
      }
    }
    return { interest, principal };
  }, [params.category, visibleEntries]);

  const summaryCards = [
    {
      label: t("ledger.moneyInCredits", "Money In (Credits)"),
      value: formatINR(categoryTotals.totalCredits),
      sub: goldLoanCreditSplit
        ? `Interest: ${formatINR(goldLoanCreditSplit.interest)} • Principal: ${formatINR(goldLoanCreditSplit.principal)}`
        : `${t("ledger.acrossLabel", "Across")} ${categoryTotals.count} ${t("ledger.entriesWord", "entries")}`,
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/60 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <ArrowDownLeft className="h-4 w-4" />,
    },
    {
      label: t("ledger.moneyOutDebits", "Money Out (Debits)"),
      value: formatINR(categoryTotals.totalDebits),
      sub: t("ledger.totalPayoutsSub", "Total payouts & disbursements"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/60 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <ArrowUpRight className="h-4 w-4" />,
    },
    {
      label: isDenominationsBook
        ? t("ledger.cashInDrawer", "Cash in Drawer")
        : t("ledger.netBalance", "Net Cash Balance"),
      value: formatINR(
        Math.abs(
          isDenominationsBook
            ? INR_DENOMINATIONS.reduce((sum, d) => sum + d * drawerTotals[d].netCount, 0)
            : categoryTotals.netBalance
        )
      ),
      sub: `${
        (isDenominationsBook
          ? INR_DENOMINATIONS.reduce((sum, d) => sum + d * drawerTotals[d].netCount, 0)
          : categoryTotals.netBalance) >= 0
          ? isDenominationsBook
            ? t("ledger.cashAvailableInHand", "Available cash in drawer")
            : t("ledger.netInflow", "Net inflow")
          : isDenominationsBook
            ? t("ledger.cashDeficitInDrawer", "Drawer payout excess")
            : t("ledger.netOutflow", "Net outflow")
      } • ${dateRangeLabel}`,
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/60 border-blue-200/80",
      iconClass: "bg-blue-100 text-primary-700",
      icon: <BookOpen className="h-4 w-4" />,
    },
  ];

  const todayStr = toIsoDate(new Date());
  const d7Range = getPresetRange("7d");
  const monthRange = getPresetRange("month");
  const hasActiveFilters = Boolean(fromDate || toDate || entryTypeFilter !== "all" || search);

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Ledger Entries..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Hero Header */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("ledger.title", "Ledger"), href: "/ledger" },
                { label: tileMeta.title },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{tileMeta.title}</h1>
            <p className="text-sm text-blue-100">
              {tileMeta.subtitle} • {dateRangeLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link href="/ledger">
              <Button
                size="sm"
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<ArrowLeft className="h-3.5 w-3.5" />}
              >
                {t("ledger.allBooks", "All Books")}
              </Button>
            </Link>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() =>
                exportToPdf(`tarka-ledger-${tileId}`, `${tileMeta.title} (${dateRangeLabel})`, EXPORT_COLS, rowsForExport)
              }
            >
              PDF
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25"
              icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              onClick={() => exportToExcel(`tarka-ledger-${tileId}`, tileMeta.title, EXPORT_COLS, rowsForExport)}
            >
              Excel
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25"
              onClick={() => exportToCsv(`tarka-ledger-${tileId}`, EXPORT_COLS, rowsForExport)}
            >
              CSV
            </Button>
            <Button
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setVoucherOpen(true)}
            >
              {t("ledger.addNewEntry", "Add New Entry")}
            </Button>
          </div>
        </div>

        {/* Clean 3-Card Book Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {summaryCards.map((item) => (
            <div key={item.label} className={`rounded-2xl border p-5 shadow-xs ${item.cardClass}`}>
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.iconClass}`}>
                  {item.icon}
                </div>
                <p className="text-xs font-bold text-neutral-700">{item.label}</p>
              </div>
              <p className="text-2xl font-extrabold text-neutral-900">{item.value}</p>
              <p className="text-xs text-neutral-500 mt-1.5">{item.sub}</p>
            </div>
          ))}
        </div>

        {/* Simple Date & Search Filter Bar */}
        <Card className="rounded-2xl space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-neutral-600 mr-1 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-primary-600" />
                {t("ledger.periodLabel", "Period:")}
              </span>
              {[
                { label: t("ledger.allDates", "All Dates"), action: () => applyDatePreset("all"), active: !fromDate && !toDate },
                { label: t("ledger.today", "Today"), action: () => applyDatePreset("today"), active: fromDate === todayStr && toDate === todayStr },
                { label: t("ledger.last7Days", "Last 7 Days"), action: () => applyDatePreset("7d"), active: fromDate === d7Range.from && toDate === d7Range.to },
                { label: t("ledger.thisMonth", "This Month"), action: () => applyDatePreset("month"), active: fromDate === monthRange.from && toDate === monthRange.to },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={preset.action}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    preset.active
                      ? "bg-primary-600 text-white shadow-xs"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200/70"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="font-semibold text-neutral-600">{t("ledger.fromLabel", "From")}</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-9 px-3 rounded-lg border border-border bg-neutral-50 text-xs text-neutral-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
              <label className="font-semibold text-neutral-600">{t("ledger.toLabel", "To")}</label>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
                className="h-9 px-3 rounded-lg border border-border bg-neutral-50 text-xs text-neutral-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-border-light items-center">
            <div className="md:col-span-2">
              <Input
                placeholder={`Search ${tileMeta.title} by entry no, account, or details...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-1 bg-neutral-100 p-1 rounded-xl">
                {[
                  { id: "all" as const, label: t("ledger.allFilter", "All") },
                  { id: "Credit" as const, label: t("ledger.moneyIn", "Money In") },
                  { id: "Debit" as const, label: t("ledger.moneyOut", "Money Out") },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEntryTypeFilter(opt.id)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      entryTypeFilter === opt.id
                        ? "bg-white text-primary-700 shadow-xs"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                    setEntryTypeFilter("all");
                    setSearch("");
                  }}
                  title="Reset Filters"
                  className="p-2 rounded-xl border border-border text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </Card>

        {/* Branch Cash Drawer Denomination Summary (shown in Cash Denominations Book) */}
        {isDenominationsBook && (
          <Card className="rounded-2xl space-y-3 border-emerald-200/80 bg-linear-to-br from-emerald-50/50 via-white to-teal-50/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Banknote className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-neutral-900">
                    {t("ledger.drawerRegisterTitle", "Branch Cash Drawer Denomination Register")} ({dateRangeLabel})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {t(
                      "ledger.drawerRegisterSub",
                      "Physical note & coin counts received vs paid out across all branch cash transactions"
                    )}
                  </p>
                </div>
              </div>
              <Badge variant="success">
                {t("ledger.netCashDrawer", "Available Cash in Drawer:")}{" "}
                {formatINR(
                  INR_DENOMINATIONS.reduce((sum, d) => sum + d * drawerTotals[d].netCount, 0)
                )}
              </Badge>
            </div>
            <div className="overflow-x-auto rounded-xl border border-neutral-300 bg-white">
              <table className="w-full min-w-140 border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-100 text-neutral-700">
                    <th className="border border-neutral-300 px-3 py-2 text-left font-extrabold">
                      {t("ledger.colDenomination", "Denomination")}
                    </th>
                    <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-emerald-800">
                      {t("ledger.colInCount", "Cash In (Notes Received)")}
                    </th>
                    <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-amber-800">
                      {t("ledger.colOutCount", "Cash Out (Notes Paid)")}
                    </th>
                    <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-primary-800">
                      {t("ledger.colNetCount", "In Drawer (Notes Left)")}
                    </th>
                    <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold">
                      {t("ledger.colNetValue", "Drawer Value (Calculation)")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {INR_DENOMINATIONS.map((d) => {
                    const s = drawerTotals[d];
                    const netValue = d * s.netCount;
                    return (
                      <tr key={d} className="hover:bg-blue-50/40">
                        <td className="border border-neutral-200 px-3 py-2 font-bold text-neutral-900">
                          ₹{d.toLocaleString("en-IN")}
                        </td>
                        <td className="border border-neutral-200 px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                          {s.inCount}
                        </td>
                        <td className="border border-neutral-200 px-3 py-2 text-right font-semibold text-amber-700 tabular-nums">
                          {s.outCount}
                        </td>
                        <td className="border border-neutral-200 px-3 py-2 text-right font-extrabold text-primary-700 tabular-nums">
                          {s.netCount}
                        </td>
                        <td className="border border-neutral-200 px-3 py-2 text-right font-bold text-neutral-900 tabular-nums">
                          {s.netCount !== 0 ? (
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-[11px] font-medium text-neutral-500">
                                {d} × {s.netCount} =
                              </span>
                              <span>{formatINR(netValue)}</span>
                            </div>
                          ) : (
                            formatINR(netValue)
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-emerald-50/70 font-extrabold text-neutral-900">
                    <td className="border border-neutral-300 px-3 py-2">{t("ledger.totalRow", "Total")}</td>
                    <td className="border border-neutral-300 px-3 py-2 text-right text-emerald-800 tabular-nums">
                      {INR_DENOMINATIONS.reduce((sum, d) => sum + drawerTotals[d].inCount, 0)}
                    </td>
                    <td className="border border-neutral-300 px-3 py-2 text-right text-amber-800 tabular-nums">
                      {INR_DENOMINATIONS.reduce((sum, d) => sum + drawerTotals[d].outCount, 0)}
                    </td>
                    <td className="border border-neutral-300 px-3 py-2 text-right text-primary-800 tabular-nums">
                      {INR_DENOMINATIONS.reduce((sum, d) => sum + drawerTotals[d].netCount, 0)}
                    </td>
                    <td className="border border-neutral-300 px-3 py-2 text-right text-emerald-900 tabular-nums">
                      {formatINR(
                        INR_DENOMINATIONS.reduce((sum, d) => sum + d * drawerTotals[d].netCount, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        )}

        {/* Entries Table */}
        <Card className="rounded-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border-light">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                {tileMeta.title} {t("ledger.entriesSuffix", "Entries")} ({visibleEntries.length})
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {t("ledger.showingEntriesFor", "Showing entries only for")} {tileMeta.title}
              </p>
            </div>
            <Badge variant="info">{dateRangeLabel}</Badge>
          </div>

          <Table data={visibleEntries} columns={columns} />
        </Card>

        {/* Add New Entry Modal */}
        <Modal
          isOpen={voucherOpen}
          onClose={() => setVoucherOpen(false)}
          title={`Add Entry — ${tileMeta.title}`}
          subtitle="Record money received or paid in this account book"
          icon={<BookOpen className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setVoucherOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="category-voucher-form">
                Save Entry
              </Button>
            </>
          }
        >
          <form id="category-voucher-form" onSubmit={handleAddVoucher} className="space-y-4">
            {/* Friendly Visual Direction Toggle */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-neutral-700">What happened with the money? *</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, type: "Credit" })}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    form.type === "Credit"
                      ? "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/15"
                      : "bg-white border-border hover:bg-neutral-50"
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-neutral-900">Money In</p>
                    <p className="text-[11px] text-neutral-500">Received / Deposit</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, type: "Debit" })}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    form.type === "Debit"
                      ? "bg-amber-50 border-amber-500 ring-2 ring-amber-500/15"
                      : "bg-white border-border hover:bg-neutral-50"
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-neutral-900">Money Out</p>
                    <p className="text-[11px] text-neutral-500">Paid / Loan Given</p>
                  </div>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/60 p-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Select
                  label="Choose Book *"
                  value={form.ledgerCategory}
                  onChange={(e) => handleCategoryChangeInForm(e.target.value as LedgerCategory)}
                  options={[
                    { label: "Gold Loan Book", value: "gold_loan" },
                    { label: "Fixed Deposit (FD) Book", value: "fixed_deposit" },
                    { label: "Share Capital Book", value: "share_capital" },
                    { label: "Cash & Bank Book", value: "cash_bank" },
                    { label: "Fees & Expenses Book", value: "income_expense" },
                  ]}
                />
                <Input
                  label="Entry Date *"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Select
                  label="Account Name *"
                  value={form.accountHead}
                  onChange={(e) => setForm({ ...form, accountHead: e.target.value })}
                  options={ACCOUNT_HEAD_OPTIONS[form.ledgerCategory].map((head) => ({
                    label: head,
                    value: head,
                  }))}
                />
                <Input
                  label="Amount (₹) *"
                  type="number"
                  min={1}
                  placeholder="e.g. 5000"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Select
                label="Payment Mode *"
                value={form.paymentMode}
                onChange={(e) => setForm({ ...form, paymentMode: e.target.value as PaymentMode })}
                options={PAYMENT_MODE_OPTIONS}
              />
              <Input
                label="Loan / FD / Share No. (Optional)"
                placeholder="e.g. GL-2026-3041"
                value={form.subLedger}
                onChange={(e) => setForm({ ...form, subLedger: e.target.value })}
              />
              <Input
                label="Short Note / Details"
                placeholder="e.g. Interest received..."
                value={form.particulars}
                onChange={(e) => setForm({ ...form, particulars: e.target.value })}
              />
            </div>

            <PaymentModeDetailsInput
              mode={form.paymentMode}
              value={paymentDetails}
              onChange={setPaymentDetails}
              cashDenominations={cashDenominations}
              onCashDenominationsChange={setCashDenominations}
              targetAmount={Number(form.amount) || 0}
              direction={form.type === "Credit" ? "in" : "out"}
            />
          </form>
        </Modal>

        {/* Cash Denomination Slip Modal */}
        <Modal
          isOpen={!!notePreviewEntry}
          onClose={() => setNotePreviewEntry(null)}
          title={notePreviewEntry ? `Cash Denomination Slip — ${notePreviewEntry.voucherNo}` : "Cash Slip"}
          subtitle={notePreviewEntry ? `${notePreviewEntry.accountHead} • ${formatDateIN(notePreviewEntry.date)}` : ""}
          icon={<Banknote className="h-5 w-5" />}
          size="md"
          footer={
            <Button variant="outline" onClick={() => setNotePreviewEntry(null)}>
              Close
            </Button>
          }
        >
          {notePreviewEntry && (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-neutral-50 border border-border-light space-y-1">
                <p className="font-bold text-neutral-900">{notePreviewEntry.particulars}</p>
                <p className="text-neutral-500">
                  Direction: <strong>{notePreviewEntry.type === "Credit" ? "Cash In (Credit)" : "Cash Out (Debit)"}</strong> • Total:{" "}
                  <strong>{formatINR(notePreviewEntry.amount)}</strong>
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {formatDenominationParts(notePreviewEntry.cashDenominations).map((part) => (
                  <div key={part.denom} className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                    <span className="font-extrabold text-neutral-900">₹{part.denom} × {part.count}</span>
                    <span className="font-bold text-emerald-700">{formatINR(part.subtotal)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
}
