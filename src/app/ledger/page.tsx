"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Calendar,
  ChevronRight,
  Coins,
  Download,
  FileSpreadsheet,
  Landmark,
  Layers,
  PieChart,
  Plus,
  Receipt,
  RotateCcw,
  Wallet,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Breadcrumbs,
  buildPaymentDetailsPayload,
  Button,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  Input,
  isPaymentModeValid,
  Modal,
  PageLoader,
  PAYMENT_MODE_OPTIONS,
  PaymentModeDetailsInput,
  Select,
  TrendChartCard,
  useToast,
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
import { mapBackendLedgerEntry, tarkaApi, type BackendTrendPoint } from "@/services/tarkaApi";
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
  { header: "Account Book", key: "ledgerCategoryLabel" },
  { header: "Account Head", key: "accountHead" },
  { header: "Reference", key: "subLedger" },
  { header: "Details", key: "particulars" },
  { header: "Type", key: "type" },
  { header: "Amount", key: "amount" },
];

const TILE_ICONS: Record<LedgerTileId, React.ReactNode> = {
  all: <Layers className="h-5 w-5" />,
  denominations: <Banknote className="h-5 w-5" />,
  gold_loan: <Coins className="h-5 w-5" />,
  fixed_deposit: <Landmark className="h-5 w-5" />,
  share_capital: <PieChart className="h-5 w-5" />,
  cash_bank: <Wallet className="h-5 w-5" />,
  income_expense: <Receipt className="h-5 w-5" />,
};

export default function LedgerPage() {
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [entries, setEntries] = useState<LedgerEntryRecord[]>([]);
  const [trendData, setTrendData] = useState<{ weekly: BackendTrendPoint[]; monthly: BackendTrendPoint[] }>({
    weekly: [],
    monthly: [],
  });
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    ledgerCategory: "cash_bank" as LedgerCategory,
    accountHead: ACCOUNT_HEAD_OPTIONS.gold_loan[0],
    date: toIsoDate(new Date()),
    subLedger: "",
    particulars: "",
    type: "Credit" as "Credit" | "Debit",
    amount: "",
    branch: "Tarka Urban Co-op Credit Society - Main Branch",
    paymentMode: "Bank Transfer" as PaymentMode,
  });
  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      tarkaApi.getLedger(),
      tarkaApi.getAnalyticsTrends("ledger").catch(() => null),
    ])
      .then(([res, trends]) => {
        if (cancelled) return;
        setEntries(res.entries.map(mapBackendLedgerEntry));
        if (trends) setTrendData({ weekly: trends.weekly, monthly: trends.monthly });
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
  }, [isBackendSession, addToast]);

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
        setEntries((prev) => [mapped, ...prev]);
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

  const dateFilteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (fromDate && entry.date < fromDate) return false;
      if (toDate && entry.date > toDate) return false;
      return true;
    });
  }, [entries, fromDate, toDate]);

  const consolidated = useMemo(() => {
    const totalCredits = dateFilteredEntries
      .filter((e) => e.type === "Credit")
      .reduce((sum, e) => sum + e.amount, 0);
    const totalDebits = dateFilteredEntries
      .filter((e) => e.type === "Debit")
      .reduce((sum, e) => sum + e.amount, 0);
    return {
      count: dateFilteredEntries.length,
      totalCredits,
      totalDebits,
      netBalance: totalCredits - totalDebits,
    };
  }, [dateFilteredEntries]);

  const tileStats = useMemo(() => {
    const map: Record<LedgerTileId, { count: number; credits: number; debits: number }> = {
      all: {
        count: consolidated.count,
        credits: consolidated.totalCredits,
        debits: consolidated.totalDebits,
      },
      denominations: { count: 0, credits: 0, debits: 0 },
      gold_loan: { count: 0, credits: 0, debits: 0 },
      fixed_deposit: { count: 0, credits: 0, debits: 0 },
      share_capital: { count: 0, credits: 0, debits: 0 },
      cash_bank: { count: 0, credits: 0, debits: 0 },
      income_expense: { count: 0, credits: 0, debits: 0 },
    };

    for (const entry of dateFilteredEntries) {
      const bucket = map[entry.ledgerCategory];
      if (bucket) {
        bucket.count += 1;
        if (entry.type === "Credit") bucket.credits += entry.amount;
        else bucket.debits += entry.amount;
      }
      if (entry.paymentMode === "Cash" && entry.cashDenominations) {
        map.denominations.count += 1;
        if (entry.type === "Credit") map.denominations.credits += entry.amount;
        else map.denominations.debits += entry.amount;
      }
    }

    return map;
  }, [dateFilteredEntries, consolidated]);

  const dateRangeLabel =
    fromDate && toDate
      ? `${formatDateIN(fromDate)} – ${formatDateIN(toDate)}`
      : fromDate
      ? `From ${formatDateIN(fromDate)}`
      : toDate
      ? `Up to ${formatDateIN(toDate)}`
      : "All Dates";

  const rowsForExport = dateFilteredEntries.map((e) => ({
    ...e,
    ledgerCategoryLabel: CATEGORY_LABEL_MAP[e.ledgerCategory],
  }));

  const buildTileHref = (tileId: LedgerTileId) => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const qs = params.toString();
    return qs ? `/ledger/${tileId}?${qs}` : `/ledger/${tileId}`;
  };

  const todayStr = toIsoDate(new Date());
  const d7Range = getPresetRange("7d");
  const monthRange = getPresetRange("month");

  const summaryCards = [
    {
      label: t("ledger.totalMoneyIn", "Total Money In (Credits)"),
      value: formatINR(consolidated.totalCredits),
      sub: `${consolidated.count} ${t("ledger.entries", "entries")}`,
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/60 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <ArrowDownLeft className="h-4 w-4" />,
    },
    {
      label: t("ledger.totalMoneyOut", "Total Money Out (Debits)"),
      value: formatINR(consolidated.totalDebits),
      sub: t("ledger.totalMoneyOutSub", "Loans given, payouts & expenses"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/60 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <ArrowUpRight className="h-4 w-4" />,
    },
    {
      label: t("ledger.netMovement", "Net Ledger Movement"),
      value: formatINR(Math.abs(consolidated.netBalance)),
      sub: `${consolidated.netBalance >= 0 ? "Net Inflow" : "Net Outflow"} • ${dateRangeLabel}`,
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/60 border-blue-200/80",
      iconClass: "bg-blue-100 text-primary-700",
      icon: <BookOpen className="h-4 w-4" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Ledger..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Hero Banner */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("ledger.title", "Ledger") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("ledger.title", "Society Account Books")}</h1>
            <p className="text-sm text-blue-100">
              {t("ledger.subtitleSelect", "See your total money in and out, then click any book below to view its entries.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/cash-desk"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25"
            >
              <Banknote className="h-4 w-4" />
              {t("cashDesk.title", "Cash Desk")}
            </Link>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => exportToPdf("tarka-ledger", `All Accounts (${dateRangeLabel})`, EXPORT_COLS, rowsForExport)}
            >
              PDF
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25"
              icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              onClick={() => exportToExcel("tarka-ledger", "All Accounts", EXPORT_COLS, rowsForExport)}
            >
              Excel
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25"
              onClick={() => exportToCsv("tarka-ledger", EXPORT_COLS, rowsForExport)}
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

        {/* Clean 3-Card Whole Society Totals */}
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

        {/* Simple, Calm Date Filter Strip */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 px-4 py-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-neutral-600 mr-1 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary-600" />
              {t("ledger.showForPeriod", "Show for Period:")}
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
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Clean, Friendly Account Book Tiles */}
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-extrabold text-neutral-900">{t("ledger.chooseBook", "Choose a Ledger Book to Open")}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {t("ledger.chooseBookSub", "Tap any card below to view entries only for that book")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {LEDGER_TILES.map((tile) => {
              const stat = tileStats[tile.id];
              return (
                <Link
                  key={tile.id}
                  href={buildTileHref(tile.id)}
                  className="group bg-white rounded-2xl border border-neutral-200/90 p-5 shadow-xs hover:border-primary-400 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${tile.iconBg}`}>
                        {TILE_ICONS[tile.id]}
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-neutral-900 group-hover:text-primary-700 transition-colors">
                          {tile.title}
                        </h3>
                        <p className="text-xs text-neutral-500 mt-0.5">{tile.subtitle}</p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-neutral-50/90 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-neutral-500 block text-[11px]">{t("ledger.moneyIn", "Money In")}</span>
                      <span className="font-bold text-emerald-700 text-sm">{formatINR(stat.credits)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-neutral-500 block text-[11px]">{t("ledger.moneyOut", "Money Out")}</span>
                      <span className="font-bold text-neutral-800 text-sm">{formatINR(stat.debits)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="text-neutral-500 font-medium">
                      {stat.count} {stat.count === 1 ? t("ledger.entry", "entry") : t("ledger.entries", "entries")}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-primary-700 group-hover:gap-1.5 transition-all">
                      {t("ledger.viewEntries", "View Entries")}
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Cashflow Trend Overview */}
        <TrendChartCard
          title={t("ledger.chartTitle", "Monthly Money In vs Money Out (₹)")}
          subtitle={t("ledger.chartSubtitle", "Track overall inflows and payouts over time")}
          weeklyData={trendData.weekly}
          monthlyData={trendData.monthly}
          primaryLabel={`${t("ledger.moneyIn", "Money In")} (₹L)`}
          secondaryLabel={`${t("ledger.moneyOut", "Money Out")} (₹L)`}
          primaryColor="#0B8A3E"
          secondaryColor="#E67E17"
          valuePrefix="₹"
          valueSuffix=""
          icon={<BookOpen className="h-4 w-4" />}
          iconBgClass="bg-blue-50 text-blue-700"
        />

        {/* Add New Entry Modal */}
        <Modal
          isOpen={voucherOpen}
          onClose={() => setVoucherOpen(false)}
          title="Add New Account Entry"
          subtitle="Record money received or paid in the society account books"
          icon={<BookOpen className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setVoucherOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="voucher-form">
                Save Entry
              </Button>
            </>
          }
        >
          <form id="voucher-form" onSubmit={handleAddVoucher} className="space-y-4">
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
                    <p className="text-xs font-extrabold text-neutral-900">{t("ledger.moneyIn", "Money In")}</p>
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
      </div>
    </DashboardLayout>
  );
}
