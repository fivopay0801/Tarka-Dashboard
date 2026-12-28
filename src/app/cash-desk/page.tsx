"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  Clock3,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Breadcrumbs,
  Button,
  CashDenominationInput,
  computeDenominationsTotal,
  createEmptyDenominations,
  INR_DENOMINATIONS,
  Input,
  PageLoader,
  useToast,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  exportToCsv,
  exportToExcel,
  exportToPdf,
  type ExportColumn,
} from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import { tarkaApi, type BackendCashDeskState } from "@/services/tarkaApi";
import type { CashDenominationsPayload } from "@/types";

const cardClass =
  "rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-xs";

function normalizeClosingDenominations(
  payload?: CashDenominationsPayload | null
): CashDenominationsPayload | null {
  if (!payload?.notes) return null;
  const notes: Record<string, number> = {};
  for (const d of INR_DENOMINATIONS) {
    notes[String(d)] = Math.max(0, Math.floor(Number(payload.notes[String(d)] || 0)));
  }
  return {
    notes,
    total: computeDenominationsTotal(notes),
  };
}

export default function CashDeskPage() {
  const { user, can, isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const requestedBranch =
    typeof window === "undefined"
      ? undefined
      : new URLSearchParams(window.location.search).get("branch")?.trim() || undefined;
  const [desk, setDesk] = useState<BackendCashDeskState | null>(null);
  const [openingCount, setOpeningCount] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [closingCount, setClosingCount] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [openingReason, setOpeningReason] = useState("");
  const [closingReason, setClosingReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"session" | "denominations" | "activity" | "history">("session");
  const autoOpeningRef = useRef(false);
  const autoOpenAttemptedKeyRef = useRef<string | null>(null);

  const canOpenDesk = can("cash_desk:open");
  const canCloseDesk = can("cash_desk:close");
  const canApproveVariance = can("cash_desk:approve");

  const loadDesk = useCallback(async () => {
    if (!isBackendSession) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const state = await tarkaApi.getCashDesk(requestedBranch);
      const prevDenominations = normalizeClosingDenominations(
        state.previous_closed_session?.closing_cash_denominations
      );
      const attemptKey = `${state.branch}:${state.business_date}`;

      if (!state.session && canOpenDesk && prevDenominations) {
        if (autoOpeningRef.current) {
          return;
        }
        if (autoOpenAttemptedKeyRef.current !== attemptKey) {
          autoOpeningRef.current = true;
          autoOpenAttemptedKeyRef.current = attemptKey;
          try {
            const openedState = await tarkaApi.openCashDesk({
              branch: requestedBranch,
              opening_cash_denominations: prevDenominations,
            });
            setDesk(openedState);
            setOpeningCount(createEmptyDenominations());
            setOpeningReason("");
            addToast({
              type: "success",
              message: t(
                "cashDesk.autoOpenedWithPrevClose",
                "Cash Desk automatically opened with previous closing denominations"
              ),
            });
            return;
          } catch (openError) {
            setDesk(state);
            setOpeningCount(prevDenominations);
            addToast({
              type: "error",
              message:
                openError instanceof Error
                  ? openError.message
                  : "Could not automatically open Cash Desk",
            });
            return;
          } finally {
            autoOpeningRef.current = false;
          }
        }
      }

      setDesk(state);
      if (!state.session && prevDenominations) {
        setOpeningCount(prevDenominations);
      }
    } catch (error) {
      addToast({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to load Cash Desk",
      });
    } finally {
      setLoading(false);
    }
  }, [addToast, canOpenDesk, isBackendSession, requestedBranch, t]);

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  const previousClose = desk?.previous_closed_session?.closing_cash_amount ?? null;
  const openingVariance =
    previousClose === null ? 0 : openingCount.total - Number(previousClose);
  const openingNeedsReason = previousClose === null || openingVariance !== 0;
  const expectedClosing = desk?.summary.expected_closing_amount ?? null;
  const closingVariance =
    expectedClosing === null ? 0 : closingCount.total - Number(expectedClosing);
  const closingNeedsReason = expectedClosing !== null && closingVariance !== 0;
  const session = desk?.session || null;
  const isOpen = session?.status === "open";
  const isPendingReview = session?.status === "pending_review";
  const isClosed = session?.status === "closed";
  const canOpen = !session && canOpenDesk && isBackendSession;
  const openingActionBlocked =
    openingNeedsReason && openingReason.trim().length < 10;
  const closingActionBlocked =
    closingNeedsReason && closingReason.trim().length < 10;

  const buildCashActivityExport = () => {
    if (!desk) return null;

    const denominations = desk.denomination_summary.denominations;
    const columns: ExportColumn[] = [
      { header: "Date", key: "date" },
      { header: "Branch", key: "branch" },
      { header: "Record Type", key: "record_type" },
      { header: "Voucher", key: "voucher_no" },
      { header: "Account Head", key: "account_head" },
      { header: "Ledger Category", key: "ledger_category" },
      { header: "Particulars", key: "particulars" },
      { header: "Payment Mode", key: "payment_mode" },
      { header: "Cash Collected (₹)", key: "cash_collected" },
      { header: "Cash Disbursed (₹)", key: "cash_disbursed" },
      ...denominations.flatMap((denomination) => [
        { header: `₹${denomination} Collected (count)`, key: `collected_${denomination}` },
        { header: `₹${denomination} Disbursed (count)`, key: `disbursed_${denomination}` },
      ]),
    ];

    const totalsRow: Record<string, string | number> = {
      date: desk.business_date,
      branch: desk.branch,
      record_type: "Daily denomination totals",
      particulars: "Collected and disbursed counts for today's cash movements",
      cash_collected: desk.summary.cash_received,
      cash_disbursed: desk.summary.cash_paid_out,
    };
    for (const denomination of denominations) {
      const key = String(denomination);
      totalsRow[`collected_${denomination}`] =
        desk.denomination_summary.in_counts[key] || 0;
      totalsRow[`disbursed_${denomination}`] =
        desk.denomination_summary.out_counts[key] || 0;
    }

    const activityRows = desk.entries.map((entry) => {
      const row: Record<string, string | number> = {
        date: entry.entry_date,
        branch: entry.branch,
        record_type: "Cash movement",
        voucher_no: entry.voucher_no,
        account_head: entry.account_head,
        ledger_category: entry.ledger_category.replaceAll("_", " "),
        particulars: entry.particulars,
        payment_mode: entry.payment_mode || "Cash",
        cash_collected: entry.type === "Credit" ? entry.cash_amount : "",
        cash_disbursed: entry.type === "Debit" ? entry.cash_amount : "",
      };

      for (const denomination of denominations) {
        const count = entry.cash_denominations?.notes?.[String(denomination)] || 0;
        row[`collected_${denomination}`] = entry.type === "Credit" ? count : 0;
        row[`disbursed_${denomination}`] = entry.type === "Debit" ? count : 0;
      }
      return row;
    });

    const pdfColumns: ExportColumn[] = [
      { header: "Date", key: "date" },
      { header: "Voucher", key: "voucher_no" },
      { header: "Account / Book", key: "account" },
      { header: "Particulars", key: "particulars" },
      { header: "Mode", key: "payment_mode" },
      { header: "Collected (₹)", key: "cash_collected" },
      { header: "Disbursed (₹)", key: "cash_disbursed" },
      { header: "Denomination counts", key: "denomination_counts" },
    ];

    const pdfRows = [
      {
        date: desk.business_date,
        voucher_no: "Daily totals",
        account: desk.branch,
        particulars: "Today's denomination-backed cash activity",
        payment_mode: "",
        cash_collected: desk.summary.cash_received,
        cash_disbursed: desk.summary.cash_paid_out,
        denomination_counts: denominations
          .map((denomination) => {
            const key = String(denomination);
            return `₹${denomination}: collected ${desk.denomination_summary.in_counts[key] || 0}, disbursed ${desk.denomination_summary.out_counts[key] || 0}`;
          })
          .join("; "),
      },
      ...desk.entries.map((entry) => {
        const counts = entry.cash_denominations?.notes || {};
        const denominationCounts = denominations
          .map((denomination) => {
            const count = counts[String(denomination)] || 0;
            return count > 0 ? `₹${denomination} x ${count}` : null;
          })
          .filter((item): item is string => item !== null)
          .join("; ");

        return {
          date: entry.entry_date,
          voucher_no: entry.voucher_no,
          account: `${entry.account_head} / ${entry.ledger_category.replaceAll("_", " ")}`,
          particulars: entry.particulars,
          payment_mode: entry.payment_mode || "Cash",
          cash_collected: entry.type === "Credit" ? entry.cash_amount : "",
          cash_disbursed: entry.type === "Debit" ? entry.cash_amount : "",
          denomination_counts: denominationCounts || "No denomination data",
        };
      }),
    ];

    return {
      filename: `cash-desk-${desk.business_date}`,
      columns,
      rows: [totalsRow, ...activityRows],
      pdfColumns,
      pdfRows,
    };
  };

  const handleExportCashActivityCsv = () => {
    const report = buildCashActivityExport();
    if (report) exportToCsv(report.filename, report.columns, report.rows);
  };

  const handleExportCashActivityExcel = () => {
    const report = buildCashActivityExport();
    if (report) exportToExcel(report.filename, "Cash Activity", report.columns, report.rows);
  };

  const handleExportCashActivityPdf = async () => {
    const report = buildCashActivityExport();
    if (report) {
      await exportToPdf(
        report.filename,
        `Cash Activity - ${desk?.business_date}`,
        report.pdfColumns,
        report.pdfRows
      );
    }
  };

  const movementCards = useMemo(
    () => [
      {
        label: t("cashDesk.openingCash", "Opening Cash"),
        value: session ? Number(session.opening_cash_amount) : null,
        icon: <Wallet className="h-4 w-4" />,
        tone: "text-blue-700 bg-blue-50",
      },
      {
        label: t("cashDesk.cashReceived", "Cash Received"),
        value: desk?.summary.cash_received ?? 0,
        icon: <ArrowDownLeft className="h-4 w-4" />,
        tone: "text-emerald-700 bg-emerald-50",
      },
      {
        label: t("cashDesk.cashPaidOut", "Cash Paid Out"),
        value: desk?.summary.cash_paid_out ?? 0,
        icon: <ArrowUpRight className="h-4 w-4" />,
        tone: "text-amber-700 bg-amber-50",
      },
      {
        label: t("cashDesk.expectedDrawerCash", "Expected Drawer Cash"),
        value: expectedClosing,
        icon: <Banknote className="h-4 w-4" />,
        tone: "text-violet-700 bg-violet-50",
      },
    ],
    [desk?.summary.cash_paid_out, desk?.summary.cash_received, expectedClosing, session, t]
  );

  const handleOpen = async () => {
    if (saving || openingActionBlocked) return;
    setSaving(true);
    try {
      const state = await tarkaApi.openCashDesk({
        branch: requestedBranch,
        opening_cash_denominations: openingCount,
        opening_reason: openingNeedsReason ? openingReason.trim() : undefined,
      });
      setDesk(state);
      setOpeningCount(createEmptyDenominations());
      setOpeningReason("");
      addToast({ type: "success", message: "Cash Desk opened for today" });
    } catch (error) {
      addToast({
        type: "error",
        message: error instanceof Error ? error.message : "Could not open Cash Desk",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClose = async () => {
    if (saving || closingActionBlocked) return;
    setSaving(true);
    try {
      const state = await tarkaApi.closeCashDesk({
        branch: requestedBranch,
        closing_cash_denominations: closingCount,
        closing_reason: closingNeedsReason ? closingReason.trim() : undefined,
      });
      setDesk(state);
      setClosingCount(createEmptyDenominations());
      setClosingReason("");
      addToast({
        type: "success",
        message:
          state.session?.status === "pending_review"
            ? "Cash Desk closed and sent for approval"
            : "Cash Desk closed successfully",
      });
    } catch (error) {
      addToast({
        type: "error",
        message: error instanceof Error ? error.message : "Could not close Cash Desk",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!session || saving) return;
    setSaving(true);
    try {
      setDesk(await tarkaApi.approveCashDeskClose(session.id, requestedBranch));
      addToast({ type: "success", message: "Cash variance approved" });
    } catch (error) {
      addToast({
        type: "error",
        message: error instanceof Error ? error.message : "Could not approve cash variance",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !desk) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Cash Desk..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <section className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Breadcrumbs
                items={[
                  { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                  { label: t("nav.ledger", "Ledger"), href: "/ledger" },
                  { label: t("cashDesk.breadcrumb", "Cash Desk") },
                ]}
              />
              <h1 className="text-2xl font-extrabold">{t("cashDesk.title", "Cash Desk")}</h1>
              <p className="max-w-2xl text-sm text-blue-100">
                {t(
                  "cashDesk.subtitle",
                  "Count the physical drawer at opening and closing. Cash transactions across loans, shares, FDs, and vouchers appear here automatically from the ledger."
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                className="border border-white/25 bg-white/15 text-white hover:bg-white/25"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void loadDesk()}
                loading={loading}
              >
                {t("common.refresh", "Refresh")}
              </Button>
              <Link
                href="/ledger"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/25 bg-white px-3 text-xs font-bold text-primary-800 hover:bg-blue-50"
              >
                <BookOpen className="h-4 w-4" />
                {t("cashDesk.openLedger", "Open Ledger")}
              </Link>
            </div>
          </div>
        </section>

        {!isBackendSession && (
          <div className={`${cardClass} flex items-start gap-3 border-amber-200 bg-amber-50`}>
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <p className="text-sm text-amber-900">
              {t(
                "cashDesk.requiresBackendSession",
                "Cash Desk requires a live backend session. Sign in with your staff account to manage the branch drawer."
              )}
            </p>
          </div>
        )}

        {isBackendSession && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  {t("cashDesk.branch", "Branch")}
                </p>
                <p className="text-lg font-extrabold text-neutral-900">
                  {(() => {
                    const b = desk?.branch || requestedBranch || user?.branchName || "Your branch";
                    return b === "Tarka Urban Co-op Credit Society - Main Branch" ? "Tarka Urban Co-op Credit Society - Main Branch" : b;
                  })()}
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700">
                <Clock3 className="h-3.5 w-3.5 text-primary-600" />
                {desk?.business_date ? formatDateIN(desk.business_date) : "Loading business date"}
              </div>
            </div>

            {loading && !desk ? (
              <div className={`${cardClass} text-sm text-neutral-500`}>
                {t("cashDesk.loadingActivity", "Loading branch cash activity…")}
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {movementCards.map((card) => (
                    <div key={card.label} className={cardClass}>
                      <div className="flex items-center gap-2">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.tone}`}>
                          {card.icon}
                        </span>
                        <span className="text-xs font-bold text-neutral-600">{card.label}</span>
                      </div>
                      <p className="mt-3 text-xl font-extrabold text-neutral-900">
                        {card.value === null ? "—" : formatINR(card.value)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Tab Bar */}
                <div className="flex flex-wrap items-center gap-2 border-b border-border-light pb-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("session")}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      activeTab === "session"
                        ? "bg-primary-700 text-white shadow-sm"
                        : "bg-white text-neutral-600 border border-border-light hover:bg-neutral-50"
                    }`}
                  >
                    {t("cashDesk.tabSession", "Drawer Session")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("denominations")}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      activeTab === "denominations"
                        ? "bg-primary-700 text-white shadow-sm"
                        : "bg-white text-neutral-600 border border-border-light hover:bg-neutral-50"
                    }`}
                  >
                    {t("cashDesk.tabDenominations", "Denominations")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("activity")}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      activeTab === "activity"
                        ? "bg-primary-700 text-white shadow-sm"
                        : "bg-white text-neutral-600 border border-border-light hover:bg-neutral-50"
                    }`}
                  >
                    <span>{t("cashDesk.tabActivity", "Today's Activity")}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        activeTab === "activity" ? "bg-white/20 text-white" : "bg-neutral-100 text-neutral-700"
                      }`}
                    >
                      {desk?.entries.length || 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("history")}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      activeTab === "history"
                        ? "bg-primary-700 text-white shadow-sm"
                        : "bg-white text-neutral-600 border border-border-light hover:bg-neutral-50"
                    }`}
                  >
                    <span>{t("cashDesk.tabHistory", "Past History")}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        activeTab === "history" ? "bg-white/20 text-white" : "bg-neutral-100 text-neutral-700"
                      }`}
                    >
                      {desk?.recent_sessions?.length || 0}
                    </span>
                  </button>
                </div>

                {activeTab === "session" && isOpen && (
                  <section className={`${cardClass} space-y-4`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-extrabold text-neutral-900">
                          {t("cashDesk.closeDrawerTitle", "Close today's drawer")}
                        </h2>
                        <p className="mt-1 text-xs text-neutral-500">
                          {t(
                            "cashDesk.closeDrawerSub",
                            "Count physical cash. Expected cash is calculated from opening balance plus/minus cash-backed ledger activity."
                          )}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                        {t("cashDesk.sessionOpen", "Session open")}
                      </span>
                    </div>
                    <CashDenominationInput
                      value={closingCount}
                      onChange={setClosingCount}
                      targetAmount={expectedClosing ?? 0}
                      direction="in"
                      allowZeroTarget
                      heading="Closing drawer count"
                      helperText="Count every note and coin physically present in the drawer."
                    />
                    {closingNeedsReason && (
                      <Input
                        label="Explain the cash difference (required)"
                        value={closingReason}
                        onChange={(event) => setClosingReason(event.target.value)}
                        placeholder="At least 10 characters; this will be visible to an approver"
                        helperText={
                          closingReason.trim().length < 10
                            ? `${10 - closingReason.trim().length} more characters required`
                            : "Reason will be saved for audit."
                        }
                        error={
                          closingReason.trim().length > 0 && closingReason.trim().length < 10
                            ? "Please enter at least 10 characters."
                            : undefined
                        }
                        required
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p
                        className={`text-xs font-semibold ${
                          closingVariance === 0 ? "text-emerald-700" : "text-amber-800"
                        }`}
                      >
                        {closingVariance === 0
                          ? "Count matches expected drawer cash."
                          : `Counted cash differs by ${formatINR(Math.abs(closingVariance))}. An authorized approver must review it.`}
                      </p>
                      {canCloseDesk && (
                        <Button
                          onClick={() => void handleClose()}
                          loading={saving}
                          disabled={closingActionBlocked}
                          icon={<CheckCircle2 className="h-4 w-4" />}
                        >
                          {t("cashDesk.closeCashDeskBtn", "Close Cash Desk")}
                        </Button>
                      )}
                    </div>
                  </section>
                )}

                {activeTab === "denominations" && (
                <section className={`${cardClass} overflow-hidden p-0`}>
                  <div className="border-b border-neutral-100 px-5 py-4">
                    <h2 className="font-extrabold text-neutral-900">
                      {t("cashDesk.denominationsTitle", "Denominations collected and disbursed")}
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {t(
                        "cashDesk.denominationsSubtitle",
                        "Physical note and coin counts from today's cash-backed ledger movements. Each transaction is counted once."
                      )}
                    </p>
                  </div>
                  <div className="overflow-x-auto p-4">
                    <table className="w-full min-w-140 border-collapse text-xs">
                      <thead>
                        <tr className="bg-neutral-100 text-neutral-700">
                          <th className="border border-neutral-300 px-3 py-2 text-left font-extrabold">
                            {t("cashDesk.denomination", "Denomination")}
                          </th>
                          <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-blue-800">
                            Opening
                          </th>
                          <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-emerald-800">
                            {t("cashDesk.collected", "Collected")}
                          </th>
                          <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-amber-800">
                            {t("cashDesk.disbursed", "Disbursed")}
                          </th>
                          <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold text-primary-800">
                            {t("cashDesk.netInDrawer", "Net in Drawer")}
                          </th>
                          <th className="border border-neutral-300 px-3 py-2 text-right font-extrabold">
                            Net Value (₹)
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {(desk?.denomination_summary.denominations || [])
                          .filter((d) => {
                            if (d !== 2000) return true;
                            const k = String(d);
                            const op = Number(session?.opening_cash_denominations?.notes?.[k] || 0);
                            const inc = desk?.denomination_summary.in_counts[k] || 0;
                            const out = desk?.denomination_summary.out_counts[k] || 0;
                            return op !== 0 || inc !== 0 || out !== 0;
                          })
                          .map((denomination) => {
                          const key = String(denomination);
                          const opening = Number(
                            session?.opening_cash_denominations?.notes?.[key] || 0
                          );
                          const collected =
                            desk?.denomination_summary.in_counts[key] || 0;
                          const disbursed =
                            desk?.denomination_summary.out_counts[key] || 0;
                          const net = opening + collected - disbursed;
                          const netValue = denomination * net;
                          return (
                            <tr key={denomination} className="hover:bg-blue-50/40">
                              <td className="border border-neutral-200 px-3 py-2 font-bold text-neutral-900">
                                ₹{denomination.toLocaleString("en-IN")}
                              </td>
                              <td className="border border-neutral-200 px-3 py-2 text-right font-semibold text-blue-700 tabular-nums">
                                {opening}
                              </td>
                              <td className="border border-neutral-200 px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                                {collected}
                              </td>
                              <td className="border border-neutral-200 px-3 py-2 text-right font-semibold text-amber-700 tabular-nums">
                                {disbursed}
                              </td>
                              <td className="border border-neutral-200 px-3 py-2 text-right font-extrabold text-primary-700 tabular-nums">
                                {net}
                              </td>
                              <td className="border border-neutral-200 px-3 py-2 text-right font-bold text-neutral-900 tabular-nums">
                                {net !== 0 ? (
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-xs font-medium text-neutral-500">
                                      {denomination} × {net}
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
                          <td className="border border-neutral-300 px-3 py-2">Total</td>
                          <td className="border border-neutral-300 px-3 py-2 text-right text-blue-800 tabular-nums">
                            {(desk?.denomination_summary.denominations || []).reduce(
                              (s, d) =>
                                s + Number(session?.opening_cash_denominations?.notes?.[String(d)] || 0),
                              0
                            )}
                          </td>
                          <td className="border border-neutral-300 px-3 py-2 text-right text-emerald-800 tabular-nums">
                            {(desk?.denomination_summary.denominations || []).reduce(
                              (s, d) => s + (desk?.denomination_summary.in_counts[String(d)] || 0),
                              0
                            )}
                          </td>
                          <td className="border border-neutral-300 px-3 py-2 text-right text-amber-800 tabular-nums">
                            {(desk?.denomination_summary.denominations || []).reduce(
                              (s, d) => s + (desk?.denomination_summary.out_counts[String(d)] || 0),
                              0
                            )}
                          </td>
                          <td className="border border-neutral-300 px-3 py-2 text-right text-primary-800 tabular-nums">
                            {(desk?.denomination_summary.denominations || []).reduce((s, d) => {
                              const k = String(d);
                              const op = Number(session?.opening_cash_denominations?.notes?.[k] || 0);
                              const inc = desk?.denomination_summary.in_counts[k] || 0;
                              const out = desk?.denomination_summary.out_counts[k] || 0;
                              return s + (op + inc - out);
                            }, 0)}
                          </td>
                          <td className="border border-neutral-300 px-3 py-2 text-right text-emerald-900 tabular-nums">
                            {formatINR(
                              (desk?.denomination_summary.denominations || []).reduce((s, d) => {
                                const k = String(d);
                                const op = Number(session?.opening_cash_denominations?.notes?.[k] || 0);
                                const inc = desk?.denomination_summary.in_counts[k] || 0;
                                const out = desk?.denomination_summary.out_counts[k] || 0;
                                return s + d * (op + inc - out);
                              }, 0)
                            )}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>
                )}

                {activeTab === "session" && isPendingReview && session && (
                  <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h2 className="font-extrabold text-amber-950">{t("cashDesk.varianceReview", "Cash variance needs review")}</h2>
                        <p className="mt-1 text-sm text-amber-900">
                          {t("cashDesk.expectedWord", "Expected")}{" "}
                          {formatINR(Number(session.expected_closing_amount || 0))};{" "}
                          {t("cashDesk.countedWord", "counted")}{" "}
                          {formatINR(Number(session.closing_cash_amount || 0))};{" "}
                          {t("cashDesk.differenceWord", "difference")}{" "}
                          {formatINR(Math.abs(Number(session.closing_variance || 0)))}.
                        </p>
                        {session.closing_reason && (
                          <p className="mt-2 text-xs text-amber-900">
                            {t("cashDesk.closingNoteLabel", "Closing note:")} {session.closing_reason}
                          </p>
                        )}
                      </div>
                      {canApproveVariance && (
                        <Button onClick={() => void handleApprove()} loading={saving}>
                          {t("cashDesk.approveCloseBtn", "Approve & close session")}
                        </Button>
                      )}
                    </div>
                  </section>
                )}

                {activeTab === "session" && isClosed && session && (
                  <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-extrabold text-emerald-950">{t("cashDesk.deskClosed", "Cash Desk closed")}</h2>
                        <p className="mt-1 text-sm text-emerald-900">
                          {t("cashDesk.countedCapWord", "Counted")}{" "}
                          {formatINR(Number(session.closing_cash_amount || 0))}{" "}
                          {t("cashDesk.againstExpectedWord", "against expected")}{" "}
                          {formatINR(Number(session.expected_closing_amount || 0))}.
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-800">
                        {session.closed_at
                          ? `${t("cashDesk.closedWord", "Closed")} ${new Date(session.closed_at).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}`
                          : t("cashDesk.closedWord", "Closed")}
                      </span>
                    </div>
                  </section>
                )}

                {activeTab === "session" && canOpen && (
                  <section className={`${cardClass} space-y-4`}>
                    <div>
                      <h2 className="text-base font-extrabold text-neutral-900">
                        {t("cashDesk.openDrawerTitle", "Open today's Cash Desk")}
                      </h2>
                      <p className="mt-1 text-xs text-neutral-500">
                        {t(
                          "cashDesk.openDrawerSub",
                          "Count the drawer before taking or paying out cash. Today's cash transactions will then be linked to this session."
                        )}
                      </p>
                    </div>
                    {previousClose !== null && (
                      <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-950">
                        {t("cashDesk.prevClosingBalance", "Previous approved closing balance:")}{" "}
                        <strong>{formatINR(Number(previousClose))}</strong>
                      </div>
                    )}
                    <CashDenominationInput
                      value={openingCount}
                      onChange={setOpeningCount}
                      targetAmount={0}
                      showTargetCash={false}
                      heading="Opening drawer count"
                      helperText="Count every note and coin available at the start of this session."
                    />
                    {openingNeedsReason && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-amber-900">
                          {previousClose === null
                            ? "A role with Cash Desk opening permission must establish the first balance."
                            : `Opening count differs from the previous close by ${formatINR(
                                Math.abs(openingVariance)
                              )}. A role with Cash Desk opening permission must establish this balance.`}
                        </p>
                        <Input
                          label="Opening balance reason (required)"
                          value={openingReason}
                          onChange={(event) => setOpeningReason(event.target.value)}
                          placeholder="At least 10 characters"
                          helperText={
                            openingReason.trim().length < 10
                              ? `${10 - openingReason.trim().length} more characters required`
                              : "Reason will be saved for audit."
                          }
                          error={
                            openingReason.trim().length > 0 && openingReason.trim().length < 10
                              ? "Please enter at least 10 characters."
                              : undefined
                          }
                          required
                        />
                      </div>
                    )}
                    {canOpenDesk && (
                      <div className="flex justify-end">
                        <Button
                          onClick={() => void handleOpen()}
                          loading={saving}
                          disabled={openingActionBlocked}
                        >
                          {t("cashDesk.openCashDeskBtn", "Open Cash Desk")}
                        </Button>
                      </div>
                    )}
                  </section>
                )}

                {activeTab === "session" && !session && !canOpenDesk && (
                  <div className={cardClass}>
                    <p className="text-sm text-neutral-600">
                      {t(
                        "cashDesk.noSessionNoPermission",
                        "No Cash Desk session is open. Your role does not have permission to open it; ask the director to update access in the RBAC matrix."
                      )}
                    </p>
                  </div>
                )}

                {activeTab === "activity" && (
                <section className={`${cardClass} overflow-hidden p-0`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-5 py-4">
                    <div>
                      <h2 className="font-extrabold text-neutral-900">{t("cashDesk.todaysActivity", "Today's cash activity")}</h2>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {t(
                          "cashDesk.todaysActivitySub",
                          "Denomination-backed cash movements from every ledger category"
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-bold text-neutral-700">
                        {desk?.entries.length || 0} {t("cashDesk.movementsWord", "movements")}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<FileText className="h-3.5 w-3.5" />}
                        onClick={() => void handleExportCashActivityPdf()}
                        disabled={!desk}
                      >
                        {t("common.pdf", "PDF")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                        onClick={handleExportCashActivityExcel}
                        disabled={!desk}
                      >
                        {t("common.excel", "Excel")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Download className="h-3.5 w-3.5" />}
                        onClick={handleExportCashActivityCsv}
                        disabled={!desk}
                      >
                        {t("common.csv", "CSV")}
                      </Button>
                    </div>
                  </div>
                  {!desk?.entries.length ? (
                    <div className="px-5 py-10 text-center">
                      <Banknote className="mx-auto h-8 w-8 text-neutral-300" />
                      <p className="mt-2 text-sm font-bold text-neutral-700">
                        {t("cashDesk.noMovementsYet", "No cash movements yet")}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500">
                        {t(
                          "cashDesk.noMovementsSub",
                          "Cash loan, FD, share, and voucher entries will show here once posted."
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-175 text-left text-sm">
                        <thead className="bg-neutral-50 text-[11px] uppercase tracking-wide text-neutral-500">
                          <tr>
                            <th className="px-5 py-3 font-bold">{t("cashDesk.colVoucherDetails", "Voucher / Details")}</th>
                            <th className="px-5 py-3 font-bold">{t("cashDesk.colBook", "Book")}</th>
                            <th className="px-5 py-3 font-bold">{t("cashDesk.colMode", "Mode")}</th>
                            <th className="px-5 py-3 font-bold">{t("cashDesk.colDenominations", "Denominations")}</th>
                            <th className="px-5 py-3 text-right font-bold">{t("cashDesk.colCashMovement", "Cash Movement")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {[...desk.entries].sort((a, b) => Number(b.id) - Number(a.id)).map((entry) => (
                            <tr key={entry.id} className="hover:bg-neutral-50/70">
                              <td className="px-5 py-3">
                                <p className="font-bold text-neutral-900">{entry.voucher_no}</p>
                                <p className="mt-0.5 max-w-md truncate text-xs text-neutral-500">
                                  {entry.particulars}
                                </p>
                              </td>
                              <td className="px-5 py-3">
                                <p className="font-semibold text-neutral-800">{entry.account_head}</p>
                                <p className="mt-0.5 text-xs text-neutral-500">
                                  {entry.ledger_category.replaceAll("_", " ")}
                                </p>
                              </td>
                              <td className="px-5 py-3 text-xs text-neutral-600">
                                {entry.payment_mode || "Cash"}
                              </td>
                              <td className="px-5 py-3 text-xs text-neutral-700">
                                {(() => {
                                  const rawDenom = entry.cash_denominations as unknown as
                                    | { counts?: Record<string, number>; notes?: Record<string, number> }
                                    | null
                                    | undefined;
                                  const counts = rawDenom?.counts || rawDenom?.notes;
                                  const parts = counts
                                    ? Object.entries(counts)
                                        .filter(([, c]) => Number(c) !== 0)
                                        .sort((a, b) => Number(b[0]) - Number(a[0]))
                                        .map(([d, c]) =>
                                          Number(c) < 0 ? `−₹${d}×${Math.abs(Number(c))}` : `₹${d}×${c}`
                                        )
                                    : [];
                                  return parts.length > 0 ? (
                                    <span className="font-medium text-neutral-700">
                                      {parts.join(", ")}
                                    </span>
                                  ) : (
                                    <span className="text-neutral-400">—</span>
                                  );
                                })()}
                              </td>
                              <td
                                className={`px-5 py-3 text-right font-extrabold ${
                                  entry.type === "Credit" ? "text-emerald-700" : "text-amber-800"
                                }`}
                              >
                                {entry.type === "Credit" ? "+" : "−"}
                                {formatINR(entry.cash_amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                )}

                {/* Past Days Cash Desk History */}
                {activeTab === "history" && (
                <section className={`${cardClass} overflow-hidden p-0`}>
                  <div className="border-b border-neutral-100 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-extrabold text-neutral-900">
                        {t("cashDesk.pastHistoryTitle", "Past Days Cash Desk History")}
                      </h2>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {t(
                          "cashDesk.pastHistorySub",
                          "Opening, expected closing, counted closing, and variance records across recent days."
                        )}
                      </p>
                    </div>
                    <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-bold text-neutral-700">
                      {desk?.recent_sessions?.length || 0} {t("cashDesk.sessionsWord", "sessions")}
                    </span>
                  </div>
                  {!desk?.recent_sessions?.length ? (
                    <div className="px-5 py-8 text-center text-xs text-neutral-500">
                      {t("cashDesk.noPastSessions", "No past Cash Desk sessions recorded yet.")}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-175 text-left text-sm">
                        <thead className="bg-neutral-50 text-[11px] uppercase tracking-wide text-neutral-500">
                          <tr>
                            <th className="px-5 py-3 font-bold">{t("cashDesk.colDate", "Date")}</th>
                            <th className="px-5 py-3 text-right font-bold">{t("cashDesk.openingCash", "Opening Cash")}</th>
                            <th className="px-5 py-3 text-right font-bold">{t("cashDesk.colExpectedClosing", "Expected Closing")}</th>
                            <th className="px-5 py-3 text-right font-bold">{t("cashDesk.colCountedClosing", "Counted Closing")}</th>
                            <th className="px-5 py-3 text-right font-bold">{t("cashDesk.colVariance", "Variance")}</th>
                            <th className="px-5 py-3 font-bold">{t("cashDesk.colStatus", "Status")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {desk.recent_sessions.map((s) => (
                            <tr key={s.id} className="hover:bg-neutral-50/70">
                              <td className="px-5 py-3 font-bold text-neutral-900">
                                {formatDateIN(s.business_date)}
                              </td>
                              <td className="px-5 py-3 text-right font-semibold text-neutral-800">
                                {formatINR(Number(s.opening_cash_amount || 0))}
                              </td>
                              <td className="px-5 py-3 text-right font-semibold text-neutral-800">
                                {s.expected_closing_amount !== null && s.expected_closing_amount !== undefined
                                  ? formatINR(Number(s.expected_closing_amount))
                                  : "—"}
                              </td>
                              <td className="px-5 py-3 text-right font-semibold text-neutral-800">
                                {s.closing_cash_amount !== null && s.closing_cash_amount !== undefined
                                  ? formatINR(Number(s.closing_cash_amount))
                                  : "—"}
                              </td>
                              <td
                                className={`px-5 py-3 text-right font-bold ${
                                  Number(s.closing_variance || 0) === 0
                                    ? "text-emerald-700"
                                    : "text-amber-700"
                                }`}
                              >
                                {s.closing_variance !== null && s.closing_variance !== undefined
                                  ? formatINR(Number(s.closing_variance))
                                  : "—"}
                              </td>
                              <td className="px-5 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                    s.status === "closed"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : s.status === "pending_review"
                                        ? "bg-amber-50 text-amber-700"
                                        : "bg-blue-50 text-primary-700"
                                  }`}
                                >
                                  {s.status.replaceAll("_", " ")}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
