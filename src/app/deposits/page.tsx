"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Landmark,
  PackagePlus,
  Plus,
  Search,
  ShieldCheck,
  Users,
  XCircle,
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
  FdCertificateModal,
  formatDenominationParts,
  formatPaymentDetailsSummary,
  PageLoader,
  Input,
  isPaymentModeValid,
  Modal,
  PaymentModeDetailsInput,
  Select,
  Table,
  TrendChartCard,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { exportFdCertificatePdf } from "@/lib/reportExport";
import { mapBackendFd, tarkaApi, type BackendTrendPoint, type FdReconciliationRecord } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CashDenominationsPayload,
  FdClosurePreview,
  FixedDepositRecord,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function computeFallbackClosurePreview(fd: FixedDepositRecord): FdClosurePreview {
  if (fd.closurePreview) return fd.closurePreview;
  const now = new Date();
  const start = new Date(fd.startDate);
  const maturity = new Date(fd.maturityDate);
  const isPremature = now < maturity;
  if (!isPremature) {
    const expInt = fd.expectedInterest ?? Math.max(0, fd.maturityAmount - fd.principal);
    return {
      is_premature: false,
      days_elapsed: Math.max(0, Math.floor((maturity.getTime() - start.getTime()) / 86400000)),
      accrued_interest: expInt,
      payable_interest_percent: 100,
      penalty_percent: 0,
      payable_interest: expInt,
      penalty_amount: 0,
      final_payout_amount: round2(fd.principal + expInt),
    };
  }
  const daysElapsed = Math.max(0, Math.floor((now.getTime() - start.getTime()) / 86400000));
  const accrued = round2(fd.principal * (fd.interestRatePA / 100) * (daysElapsed / 365));
  const payoutPct = fd.prematurePayoutPercent ?? 60;
  const penaltyPct = fd.prematurePenaltyPercent ?? round2(100 - payoutPct);
  const payable = round2(accrued * (payoutPct / 100));
  const penalty = round2(accrued - payable);
  return {
    is_premature: true,
    days_elapsed: daysElapsed,
    accrued_interest: accrued,
    payable_interest_percent: payoutPct,
    penalty_percent: penaltyPct,
    payable_interest: payable,
    penalty_amount: penalty,
    final_payout_amount: round2(fd.principal + payable),
  };
}

export default function DepositsPage() {
  const { isBackendSession, can } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [deposits, setDeposits] = useState<FixedDepositRecord[]>([]);
  const [trendData, setTrendData] = useState<{ weekly: BackendTrendPoint[]; monthly: BackendTrendPoint[] }>({
    weekly: [],
    monthly: [],
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | FixedDepositRecord["status"]>("ALL");
  const [previewFd, setPreviewFd] = useState<FixedDepositRecord | null>(null);
  const [detailFd, setDetailFd] = useState<FixedDepositRecord | null>(null);
  const [closingFd, setClosingFd] = useState<FixedDepositRecord | null>(null);
  const [closurePaymentMode, setClosurePaymentMode] = useState<PaymentMode>("Bank Transfer");
  const [closureDenominations, setClosureDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [closurePaymentDetails, setClosurePaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );
  const [isClosing, setIsClosing] = useState(false);
  const [isReconcileOpen, setIsReconcileOpen] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconciliationHistory, setReconciliationHistory] = useState<FdReconciliationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reconcileReason, setReconcileReason] = useState("");
  const [reconcileDraft, setReconcileDraft] = useState({
    principalAmount: "",
    interestRate: "",
    tenureMonths: "",
    payoutType: "maturity" as "maturity" | "monthly" | "both",
    startDate: "",
    maturityDate: "",
    nomineeName: "",
  });

  useEffect(() => {
    if (!isBackendSession) {
      setDeposits([]);
      setTrendData({ weekly: [], monthly: [] });
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      tarkaApi.getFixedDeposits(),
      tarkaApi.getAnalyticsTrends("deposits").catch(() => null),
    ])
      .then(([rows, trends]) => {
        if (cancelled) return;
        setDeposits(rows.map(mapBackendFd));
        if (trends) setTrendData({ weekly: trends.weekly, monthly: trends.monthly });
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load fixed deposits",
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

  const canManageDeposits = can("deposits:create");

  useEffect(() => {
    if (!isBackendSession || !detailFd) {
      setReconciliationHistory([]);
      return;
    }
    let cancelled = false;
    tarkaApi.getFixedDepositReconciliations(detailFd.id)
      .then((rows) => { if (!cancelled) setReconciliationHistory(rows); })
      .catch(() => { if (!cancelled) setReconciliationHistory([]); });
    return () => { cancelled = true; };
  }, [detailFd?.id, isBackendSession]);

  const openCloseModal = (row: FixedDepositRecord) => {
    setClosingFd(row);
    setClosurePaymentMode("Bank Transfer");
    setClosureDenominations(createEmptyDenominations());
    setClosurePaymentDetails(createEmptyPaymentDetails());
  };

  const openReconcileModal = (row: FixedDepositRecord) => {
    setReconcileDraft({
      principalAmount: String(row.principal),
      interestRate: String(row.interestRatePA),
      tenureMonths: String(row.tenureMonths),
      payoutType: row.payoutType || "maturity",
      startDate: row.startDate.slice(0, 10),
      maturityDate: row.maturityDate.slice(0, 10),
      nomineeName: row.nomineeName || "",
    });
    setReconcileReason("");
    setIsReconcileOpen(true);
  };

  const activeClosurePreview = useMemo(
    () => (closingFd ? computeFallbackClosurePreview(closingFd) : null),
    [closingFd]
  );

  const cashRoundedPayout = activeClosurePreview
    ? Math.round(activeClosurePreview.final_payout_amount)
    : 0;

  const filtered = deposits.filter((fd) => {
    if (statusFilter !== "ALL" && fd.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      fd.memberName.toLowerCase().includes(q) ||
      fd.fdNumber.toLowerCase().includes(q) ||
      fd.memberId.toLowerCase().includes(q) ||
      (fd.productName || "").toLowerCase().includes(q)
    );
  });

  const handleConfirmCloseFd = async () => {
    if (!closingFd || !activeClosurePreview || isClosing) return;

    const targetCloseAmount =
      closurePaymentMode === "Cash" ? cashRoundedPayout : activeClosurePreview.final_payout_amount;
    if (
      !isPaymentModeValid(
        closurePaymentMode,
        closurePaymentDetails,
        closureDenominations,
        targetCloseAmount
      )
    ) {
      addToast({
        type: "error",
        message:
          closurePaymentMode === "Cash"
            ? `Cash denominations total (${formatINR(closureDenominations.total)}) must match cash payout (${formatINR(cashRoundedPayout)})`
            : `Please complete all required ${closurePaymentMode} payment details`,
      });
      return;
    }

    setIsClosing(true);
    try {
      const closed = await tarkaApi.closeFixedDeposit(closingFd.id, {
        payment_mode: closurePaymentMode,
        cash_denominations: closurePaymentMode === "Cash" ? closureDenominations : undefined,
        payment_details: buildPaymentDetailsPayload(closurePaymentMode, closurePaymentDetails),
      });
      const mapped = mapBackendFd(closed);
      setDeposits((prev) => prev.map((d) => (d.id === mapped.id ? mapped : d)));
      setClosingFd(null);
      setDetailFd(mapped);
      const payout = closed.closure_receipt?.final_payout_amount ?? mapped.finalPayoutAmount;
      addToast({
        type: "success",
        message: payout
          ? `FD ${mapped.fdNumber} closed (${mapped.status}). Final payout: ${formatINR(payout)} via ${closurePaymentMode}`
          : `FD ${mapped.fdNumber} closed (${mapped.status})`,
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to close Fixed Deposit",
      });
    } finally {
      setIsClosing(false);
    }
  };

  const handleReconcileFd = async () => {
    if (!detailFd || isReconciling) return;
    if (false) {
      addToast({ type: "error", message: "Enter a reconciliation reason of at least 10 characters" });
      return;
    }

    setIsReconciling(true);
    try {
      const updated = await tarkaApi.reconcileFixedDeposit(detailFd.id, {
        reason: reconcileReason.trim(),
        principal_amount: Number(reconcileDraft.principalAmount),
        interest_rate: Number(reconcileDraft.interestRate),
        tenure_months: Number(reconcileDraft.tenureMonths),
        payout_type: reconcileDraft.payoutType,
        start_date: reconcileDraft.startDate,
        maturity_date: reconcileDraft.maturityDate,
        nominee_name: reconcileDraft.nomineeName.trim() || null,
      });
      const mapped = mapBackendFd(updated);
      setDeposits((prev) => prev.map((row) => (row.id === mapped.id ? mapped : row)));
      setDetailFd(mapped);
      setIsReconcileOpen(false);
      setReconciliationHistory(await tarkaApi.getFixedDepositReconciliations(mapped.id));
      addToast({ type: "success", message: `FD ${mapped.fdNumber} reconciliation saved` });
    } catch (err) {
      addToast({ type: "error", message: err instanceof Error ? err.message : "Failed to reconcile FD" });
    } finally {
      setIsReconciling(false);
    }
  };

  const columns: TableColumn<FixedDepositRecord>[] = [
    {
      key: "fdNumber",
      header: "FD Number",
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "memberName",
      header: "Member & Scheme",
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{row.memberName}</p>
          <p className="text-xs text-neutral-500">
            {row.memberId}
            {row.productName ? ` • ${row.productName}` : ""}
          </p>
        </div>
      ),
    },
    { key: "principal", header: "Principal", render: (v) => formatINR(Number(v)) },
    {
      key: "interestRatePA",
      header: "Rate (P.A.)",
      render: (v) => <Badge variant="info">{String(v)}% P.A.</Badge>,
    },
    { key: "tenureMonths", header: "Tenure", render: (v) => `${v} Months` },
    {
      key: "maturityAmount",
      header: "Maturity Value",
      render: (v) => <span className="font-extrabold text-emerald-700">{formatINR(Number(v))}</span>,
    },
    { key: "maturityDate", header: "Maturity Date", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <Badge dot variant={v === "Active" ? "success" : v === "Matured" ? "info" : "warning"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "Actions",
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="View FD Details & Settlement"
            aria-label={`View details for ${row.fdNumber}`}
            onClick={() => setDetailFd(row)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <FileText className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Preview FD Certificate"
            aria-label={`Preview certificate ${row.fdNumber}`}
            onClick={() => setPreviewFd(row)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Download FD Certificate PDF"
            aria-label={`Download PDF for ${row.fdNumber}`}
            onClick={async () => {
              await exportFdCertificatePdf(row);
              addToast({ type: "success", message: `Downloaded ${row.fdNumber} FD Certificate PDF` });
            }}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
          {isBackendSession && row.status === "Active" && canManageDeposits && (
            <button
              type="button"
              title="Close FD (Matured / Premature)"
              aria-label={`Close FD ${row.fdNumber}`}
              onClick={() => openCloseModal(row)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const activeFds = deposits.filter((f) => f.status === "Active");
  const totalFdCorpusValue = activeFds.reduce((sum, f) => sum + f.principal, 0);

  const kpis = [
    {
      label: t("deposits.totalFdCorpus", "Total FD Corpus"),
      value: formatINR(totalFdCorpusValue),
      sub: t("deposits.totalFdSub", "Active fixed deposit principal"),
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconClass: "bg-violet-100 text-violet-700",
      icon: <Landmark className="h-4 w-4" />,
    },
    {
      label: t("deposits.activeFdAccounts", "Active FD Accounts"),
      value: String(activeFds.length),
      sub: t("deposits.activeFdSub", "Ongoing term deposits"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: t("deposits.totalMembersBase", "Unique FD Depositors"),
      value: String(new Set(deposits.map((d) => d.memberId)).size),
      sub: t("deposits.membersHoldingFds", "Members holding FDs"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Users className="h-4 w-4" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Fixed Deposits..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs items={[{ label: t("common.dashboard", "Dashboard"), href: "/dashboard" }, { label: t("deposits.title", "Fixed Deposits (FD)") }]} />
            <h1 className="text-2xl font-extrabold text-white">{t("deposits.title", "Fixed Deposits (FD)")}</h1>
            <p className="text-sm text-blue-100">{t("deposits.subtitle", "Monitor society fixed deposit accounts, maturity schedules, and premature closures.")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/deposits/products">
              <Button
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<PackagePlus className="h-4 w-4" />}
              >
                {t("deposits.fdProductsBtn", "FD Products")}
              </Button>
            </Link>
            {canManageDeposits && (
              <Link href="/deposits/add">
                <Button
                  className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                  icon={<Plus className="h-4 w-4" />}
                >
                  {t("deposits.bookNewFd", "Book New FD")}
                </Button>
              </Link>
            )}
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

        <TrendChartCard
          title={t("deposits.trendTitle", "Fixed Deposit Trend (₹)")}
          subtitle={t("deposits.trendSubtitle", "Monitor FD corpus growth and active accounts by week or month")}
          weeklyData={trendData.weekly}
          monthlyData={trendData.monthly}
          primaryLabel={t("deposits.fdCorpusLabel", "FD Corpus (₹)")}
          secondaryLabel={t("deposits.activeAccountsLabel", "Active Accounts")}
          primaryColor="#7C3AED"
          secondaryColor="#0B8A3E"
          icon={<Landmark className="h-4 w-4" />}
          iconBgClass="bg-violet-50 text-violet-700"
        />

        <Card className="rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1">
            <Input
              placeholder={t("deposits.searchPlaceholder", "Search by FD number, member name, scheme, or TUC ID...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 bg-neutral-100 p-1 rounded-xl">
            {(["ALL", "Active", "Matured", "Premature Closed"] as const).map((st) => {
              const stLabel =
                st === "ALL"
                  ? t("deposits.statusAll", "All")
                  : st === "Active"
                    ? t("deposits.statusActive", "Active")
                    : st === "Matured"
                      ? t("deposits.statusMatured", "Matured")
                      : t("deposits.statusPrematureClosed", "Premature Closed");
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-primary-700 shadow-xs"
                      : "text-neutral-600 hover:text-neutral-900"
                  }`}
                >
                  {stLabel}
                </button>
              );
            })}
          </div>
        </Card>

        <Table data={filtered} columns={columns} />

        <FdCertificateModal certificate={previewFd} onClose={() => setPreviewFd(null)} />

        {/* FD Detail & Closure Settlement Modal */}
        <Modal
          isOpen={!!detailFd}
          onClose={() => setDetailFd(null)}
          title={detailFd ? `FD Account — ${detailFd.fdNumber}` : "FD Details"}
          subtitle={detailFd ? `${detailFd.memberName} (${detailFd.memberId})` : ""}
          icon={<Landmark className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" onClick={() => setDetailFd(null)}>
                Close
              </Button>
              {detailFd && detailFd.status === "Active" && canManageDeposits && (
                <Button
                  variant="danger"
                  onClick={() => {
                    const target = detailFd;
                    setDetailFd(null);
                    openCloseModal(target);
                  }}
                >
                  Close FD
                </Button>
              )}
              {detailFd && canManageDeposits && (
                <Button variant="outline" onClick={() => openReconcileModal(detailFd)}>
                  Edit / Reconcile
                </Button>
              )}
            </>
          }
        >
          {detailFd && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Product Scheme</p>
                  <p className="font-bold text-neutral-900 mt-0.5">{detailFd.productName || "—"}</p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Principal Amount</p>
                  <p className="font-extrabold text-neutral-900 mt-0.5">{formatINR(detailFd.principal)}</p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Rate &amp; Tenure</p>
                  <p className="font-bold text-neutral-900 mt-0.5">
                    {detailFd.interestRatePA}% P.A. • {detailFd.tenureMonths} Months
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Maturity Value</p>
                  <p className="font-extrabold text-emerald-700 mt-0.5">{formatINR(detailFd.maturityAmount)}</p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Start / Maturity Date</p>
                  <p className="font-bold text-neutral-900 mt-0.5">
                    {formatDateIN(detailFd.startDate)} → {formatDateIN(detailFd.maturityDate)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Premature Policy</p>
                  <p className="font-bold text-amber-800 mt-0.5">
                    {detailFd.prematurePayoutPercent}% Paid / {detailFd.prematurePenaltyPercent}% Penalty
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Opening Payment Mode</p>
                  <p className="font-bold text-neutral-900 mt-0.5">{detailFd.paymentMode || "—"}</p>
                  {detailFd.paymentMode && detailFd.paymentMode !== "Cash" && (detailFd.paymentDetails || detailFd.paymentReference) && (
                    <p className="text-[11px] text-neutral-600 mt-0.5">
                      {formatPaymentDetailsSummary(detailFd.paymentMode, detailFd.paymentDetails, detailFd.paymentReference)}
                    </p>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Nominee</p>
                  <p className="font-bold text-neutral-900 mt-0.5">{detailFd.nomineeName || "—"}</p>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <p className="text-neutral-500">Status</p>
                  <div className="mt-0.5">
                    <Badge dot variant={detailFd.status === "Active" ? "success" : detailFd.status === "Matured" ? "info" : "warning"}>
                      {detailFd.status}
                    </Badge>
                  </div>
                </div>
              </div>

              {detailFd.paymentMode === "Cash" && detailFd.cashDenominations && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-900">
                    <Banknote className="h-4 w-4 text-emerald-700" />
                    <span>Opening Cash Denominations ({formatINR(detailFd.cashDenominations.total)})</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {formatDenominationParts(detailFd.cashDenominations).map((part) => (
                      <span key={part.denom} className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 font-semibold text-neutral-800">
                        ₹{part.denom} × {part.count} = {formatINR(part.subtotal)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detailFd.status !== "Active" && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-blue-950">Closure Settlement Summary</span>
                    <span className="text-neutral-600 font-semibold">
                      Closed on {detailFd.closedAt ? formatDateIN(detailFd.closedAt) : "—"} via {detailFd.closurePaymentMode || "—"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <p className="text-neutral-500">Accrued Interest (100%)</p>
                      <p className="font-bold text-neutral-900">{formatINR(detailFd.accruedInterest ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Payable Interest ({detailFd.isPrematureClosed ? `${detailFd.prematurePayoutPercent}%` : "100%"})</p>
                      <p className="font-bold text-emerald-700">{formatINR(detailFd.payableInterest ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Penalty Deducted</p>
                      <p className="font-bold text-rose-700">{formatINR(detailFd.penaltyAmount ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Final Net Payout</p>
                      <p className="font-extrabold text-primary-700 text-sm">{formatINR(detailFd.finalPayoutAmount ?? 0)}</p>
                    </div>
                  </div>
                  {detailFd.closurePaymentMode === "Cash" && detailFd.closureCashDenominations && (
                    <div className="pt-2 border-t border-blue-200/70 space-y-1.5">
                      <p className="font-bold text-neutral-700">Closure Payout Cash Denominations:</p>
                      <div className="flex flex-wrap gap-2">
                        {formatDenominationParts(detailFd.closureCashDenominations).map((part) => (
                          <span key={part.denom} className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 font-semibold text-neutral-800">
                            ₹{part.denom} × {part.count} = {formatINR(part.subtotal)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {reconciliationHistory.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
                  <p className="font-extrabold text-amber-950">Reconciliation Audit Trail</p>
                  {reconciliationHistory.map((entry) => (
                    <div key={entry.id} className="rounded-lg bg-white border border-amber-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-neutral-900">Edited by {entry.actor_role}</span>
                        <span className="text-neutral-500">{formatDateIN(String(entry.created_at).slice(0, 10))}</span>
                      </div>
                      <p className="mt-1 text-neutral-700"><span className="font-bold">Reason:</span> {entry.reason}</p>
                      <div className="mt-2 space-y-1">
                        {Object.entries(entry.changed_fields).map(([field, change]) => (
                          <p key={field} className="text-neutral-600">
                            <span className="font-mono font-bold text-primary-700">{field}</span>: {String(change.before ?? "—")} → {String(change.after ?? "—")}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* Close FD Modal with Live Premature Quote + Cash Denominations */}
        <Modal
          isOpen={!!closingFd}
          onClose={() => {
            if (!isClosing) setClosingFd(null);
          }}
          title={closingFd ? `Close Fixed Deposit — ${closingFd.fdNumber}` : "Close Fixed Deposit"}
          subtitle={closingFd ? `${closingFd.memberName} (${closingFd.memberId}) • ${closingFd.productName || "FD"}` : ""}
          icon={<Landmark className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isClosing} onClick={() => setClosingFd(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={
                  isClosing ||
                  !activeClosurePreview ||
                  !isPaymentModeValid(
                    closurePaymentMode,
                    closurePaymentDetails,
                    closureDenominations,
                    closurePaymentMode === "Cash"
                      ? cashRoundedPayout
                      : activeClosurePreview.final_payout_amount
                  )
                }
                onClick={handleConfirmCloseFd}
              >
                {isClosing ? "Closing FD..." : "Confirm FD Closure & Post to Ledger"}
              </Button>
            </>
          }
        >
          {closingFd && activeClosurePreview && (
            <div className="space-y-4 text-xs text-neutral-700">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-amber-950">
                    <ShieldCheck className="h-4 w-4 text-amber-700" />
                    <span>
                      {activeClosurePreview.is_premature
                        ? `Premature Closure Settlement (${activeClosurePreview.days_elapsed} Days Held)`
                        : "Matured Closure Settlement"}
                    </span>
                  </div>
                  <Badge variant={activeClosurePreview.is_premature ? "warning" : "success"}>
                    {activeClosurePreview.is_premature
                      ? `${activeClosurePreview.payable_interest_percent}% Earned Interest Payable`
                      : "100% Maturity Interest Payable"}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-white rounded-xl border border-amber-200/80 p-3">
                  <div>
                    <p className="text-neutral-500">Principal Invested</p>
                    <p className="font-extrabold text-neutral-900 text-sm">{formatINR(closingFd.principal)}</p>
                  </div>
                  <div>
                    <p className="text-neutral-500">Interest Earned Till Today (100%)</p>
                    <p className="font-bold text-neutral-900 text-sm">{formatINR(activeClosurePreview.accrued_interest)}</p>
                  </div>
                  <div>
                    <p className="text-neutral-500">
                      Payable Interest ({activeClosurePreview.payable_interest_percent}%)
                    </p>
                    <p className="font-extrabold text-emerald-700 text-sm">{formatINR(activeClosurePreview.payable_interest)}</p>
                  </div>
                  <div>
                    <p className="text-neutral-500">
                      Penalty Deducted ({activeClosurePreview.penalty_percent}%)
                    </p>
                    <p className="font-bold text-rose-700 text-sm">{formatINR(activeClosurePreview.penalty_amount)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-neutral-500">Final Payout to Customer</p>
                    <p className="font-extrabold text-primary-700 text-base">
                      {closurePaymentMode === "Cash"
                        ? `${formatINR(cashRoundedPayout)} (rounded to whole ₹1 for cash payout)`
                        : formatINR(activeClosurePreview.final_payout_amount)}
                    </p>
                  </div>
                </div>
              </div>

              <Select
                label="Closure Payout Mode *"
                value={closurePaymentMode}
                onChange={(e) => setClosurePaymentMode(e.target.value as PaymentMode)}
                options={[
                  { label: "Bank Transfer (NEFT / IMPS / RTGS)", value: "Bank Transfer" },
                  { label: "Cash (Branch Counter)", value: "Cash" },
                  { label: "UPI", value: "UPI" },
                ]}
              />

              <PaymentModeDetailsInput
                mode={closurePaymentMode}
                value={closurePaymentDetails}
                onChange={setClosurePaymentDetails}
                cashDenominations={closureDenominations}
                onCashDenominationsChange={setClosureDenominations}
                targetAmount={
                  closurePaymentMode === "Cash"
                    ? cashRoundedPayout
                    : activeClosurePreview.final_payout_amount
                }
                direction="out"
              />
            </div>
          )}
        </Modal>

        {/* Reconcile FD Modal */}
        <Modal
          isOpen={isReconcileOpen}
          onClose={() => { if (!isReconciling) setIsReconcileOpen(false); }}
          title={detailFd ? `Reconcile FD — ${detailFd.fdNumber}` : "Reconcile FD"}
          subtitle="Correct inaccurate entries and retain a mandatory audit record"
          icon={<ShieldCheck className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isReconciling} onClick={() => setIsReconcileOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={isReconciling} onClick={handleReconcileFd}>Save Reconciliation</Button>
            </>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Principal Amount" type="number" value={reconcileDraft.principalAmount} onChange={(e) => setReconcileDraft((p) => ({ ...p, principalAmount: e.target.value }))} />
            <Input label="Interest Rate (P.A.)" type="number" value={reconcileDraft.interestRate} onChange={(e) => setReconcileDraft((p) => ({ ...p, interestRate: e.target.value }))} />
            <Input label="Tenure (Months)" type="number" value={reconcileDraft.tenureMonths} onChange={(e) => setReconcileDraft((p) => ({ ...p, tenureMonths: e.target.value }))} />
            <Select label="Payout Type" value={reconcileDraft.payoutType} onChange={(e) => setReconcileDraft((p) => ({ ...p, payoutType: e.target.value as "maturity" | "monthly" | "both" }))} options={[{ label: "Maturity", value: "maturity" }, { label: "Monthly", value: "monthly" }, { label: "Both", value: "both" }]} />
            <Input label="Start Date" type="date" value={reconcileDraft.startDate} onChange={(e) => setReconcileDraft((p) => ({ ...p, startDate: e.target.value }))} />
            <Input label="Maturity Date" type="date" value={reconcileDraft.maturityDate} onChange={(e) => setReconcileDraft((p) => ({ ...p, maturityDate: e.target.value }))} />
            <div className="sm:col-span-2">
              <Input label="Nominee Name" value={reconcileDraft.nomineeName} onChange={(e) => setReconcileDraft((p) => ({ ...p, nomineeName: e.target.value }))} />
            </div>
            <div className="sm:col-span-2">
              <Input label="Reconciliation Reason (Optional)" placeholder="Explain why this entry is being corrected" value={reconcileReason} onChange={(e) => setReconcileReason(e.target.value)} />
            </div>
          </div>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
