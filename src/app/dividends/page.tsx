"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  Percent,
  PieChart,
  Save,
  Search,
  Users,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Input,
  PageLoader,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import { tarkaApi } from "@/services/tarkaApi";
import type {
  DividendAllocation,
  DividendDeclaration,
  DividendPreviewResponse,
} from "@/types";

const EXPORT_COLUMNS: ExportColumn[] = [
  { header: "Member ID", key: "member_code" },
  { header: "Member Name", key: "member_name" },
  { header: "Branch", key: "branch" },
  { header: "Shares Held", key: "shares_held" },
  { header: "Shareholding (%)", key: "share_percentage_display" },
  { header: "Dividend / Share (INR)", key: "dividend_per_share_display" },
  { header: "Payable Dividend (INR)", key: "dividend_amount_display" },
];

export default function DividendsPage() {
  const { isBackendSession, can } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const canDeclare = can("dividends:declare");

  const [declarations, setDeclarations] = useState<DividendDeclaration[]>([]);
  const [selectedView, setSelectedView] = useState<string>("live");
  const [activeDeclaration, setActiveDeclaration] = useState<DividendDeclaration | null>(null);
  const [livePreview, setLivePreview] = useState<DividendPreviewResponse | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Calculator / Report Generation Form
  const [title, setTitle] = useState("Annual Dividend Distribution");
  const [financialYear, setFinancialYear] = useState("2025-26");
  const [profitPoolInput, setProfitPoolInput] = useState("100000");
  const [notes, setNotes] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const loadDeclarations = useCallback(async () => {
    if (!isBackendSession) {
      setIsInitialLoading(false);
      return;
    }
    try {
      const list = await tarkaApi.getDividends();
      setDeclarations(list);
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load saved dividend reports",
      });
    } finally {
      setIsInitialLoading(false);
    }
  }, [isBackendSession, addToast]);

  useEffect(() => {
    loadDeclarations();
  }, [loadDeclarations]);

  // Live preview calculation (debounced) when in "live" mode
  useEffect(() => {
    if (!isBackendSession || selectedView !== "live") return;
    const numericProfit = Number(profitPoolInput);
    const safeProfit = Number.isFinite(numericProfit) && numericProfit >= 0 ? numericProfit : 0;

    let cancelled = false;
    const timer = setTimeout(() => {
      setIsLoading(true);
      tarkaApi
        .previewDividend(safeProfit)
        .then((res) => {
          if (!cancelled) setLivePreview(res);
        })
        .catch((err) => {
          if (!cancelled) {
            addToast({
              type: "error",
              message: err instanceof Error ? err.message : "Failed to calculate dividend preview",
            });
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isBackendSession, selectedView, profitPoolInput, addToast]);

  // Load saved declaration details when selected
  useEffect(() => {
    if (!isBackendSession || selectedView === "live") {
      setActiveDeclaration(null);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    tarkaApi
      .getDividendById(selectedView)
      .then((res) => {
        if (!cancelled) setActiveDeclaration(res);
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load dividend report",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, selectedView, addToast]);

  const currentSummary = useMemo(() => {
    if (selectedView !== "live" && activeDeclaration) {
      return {
        title: `${activeDeclaration.title} (${activeDeclaration.declaration_code})`,
        financialYear: activeDeclaration.financial_year,
        totalProfitPool: activeDeclaration.total_profit_pool,
        totalEligibleShares: activeDeclaration.total_eligible_shares,
        dividendPerShare: activeDeclaration.dividend_per_share,
        totalAllocatedAmount: activeDeclaration.total_allocated_amount,
        totalMembers: activeDeclaration.total_members,
        allocations: activeDeclaration.allocations || [],
        createdAt: activeDeclaration.created_at,
        notes: activeDeclaration.notes,
      };
    }
    return {
      title: title.trim() || "Dividend Distribution Preview",
      financialYear: financialYear.trim() || "2025-26",
      totalProfitPool: livePreview?.total_profit_pool ?? 0,
      totalEligibleShares: livePreview?.total_eligible_shares ?? 0,
      dividendPerShare: livePreview?.dividend_per_share ?? 0,
      totalAllocatedAmount: livePreview?.total_allocated_amount ?? 0,
      totalMembers: livePreview?.total_members ?? 0,
      allocations: livePreview?.allocations ?? [],
      createdAt: null,
      notes: notes.trim() || null,
    };
  }, [selectedView, activeDeclaration, livePreview, title, financialYear, notes]);

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return currentSummary.allocations;
    return currentSummary.allocations.filter(
      (row) =>
        row.member_code.toLowerCase().includes(q) ||
        row.member_name.toLowerCase().includes(q) ||
        row.branch.toLowerCase().includes(q)
    );
  }, [currentSummary.allocations, searchQuery]);

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDeclare || isSaving) return;

    const numericProfit = Number(profitPoolInput);
    if (!title.trim() || !financialYear.trim()) {
      addToast({ type: "error", message: "Report title and financial year are required." });
      return;
    }
    if (!Number.isFinite(numericProfit) || numericProfit <= 0) {
      addToast({ type: "error", message: "Total Distributable Profit must be greater than 0." });
      return;
    }

    setIsSaving(true);
    try {
      const saved = await tarkaApi.createDividendDeclaration({
        title: title.trim(),
        financial_year: financialYear.trim(),
        total_profit_pool: numericProfit,
        notes: notes.trim() || undefined,
      });
      await loadDeclarations();
      setActiveDeclaration(saved);
      setSelectedView(String(saved.id));
      addToast({
        type: "success",
        message: `Dividend report ${saved.declaration_code} saved (${saved.total_members} members).`,
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save dividend report",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const buildExportRows = () => {
    return filteredAllocations.map((row) => ({
      member_code: row.member_code,
      member_name: row.member_name,
      branch: row.branch,
      shares_held: row.shares_held,
      share_percentage_display: `${row.share_percentage.toFixed(2)}%`,
      dividend_per_share_display: currentSummary.dividendPerShare.toFixed(4),
      dividend_amount_display: row.dividend_amount.toFixed(2),
    }));
  };

  const getExportFilename = () => {
    const slug = currentSummary.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return `dividend-report-${slug || "tarka"}`;
  };

  const handleExportCsv = () => {
    if (filteredAllocations.length === 0) return;
    exportToCsv(getExportFilename(), EXPORT_COLUMNS, buildExportRows());
    addToast({ type: "success", message: "Dividend report CSV downloaded." });
  };

  const handleExportExcel = () => {
    if (filteredAllocations.length === 0) return;
    exportToExcel(getExportFilename(), "Dividend Report", EXPORT_COLUMNS, buildExportRows());
    addToast({ type: "success", message: "Dividend report Excel (.xlsx) downloaded." });
  };

  const handleExportPdf = async () => {
    if (filteredAllocations.length === 0) return;
    const reportHeading = `${currentSummary.title} | FY ${currentSummary.financialYear} | Profit Pool: ${formatINR(
      currentSummary.totalProfitPool
    )} | Rate: Rs. ${currentSummary.dividendPerShare.toFixed(4)}/share`;
    await exportToPdf(getExportFilename(), reportHeading, EXPORT_COLUMNS, buildExportRows());
    addToast({ type: "success", message: "Branded Dividend PDF report downloaded." });
  };

  const columns: TableColumn<DividendAllocation>[] = [
    {
      key: "member_code",
      header: t("dividends.colMemberId", "Member ID"),
      sortable: true,
      render: (_, r) => <span className="font-mono font-bold text-primary-700">{r.member_code}</span>,
    },
    {
      key: "member_name",
      header: t("dividends.colMemberName", "Member Name"),
      sortable: true,
      render: (_, r) => <span className="font-semibold text-neutral-900">{r.member_name}</span>,
    },
    {
      key: "branch",
      header: t("dividends.colBranch", "Branch"),
      render: (_, r) => <span className="text-neutral-600">{r.branch}</span>,
    },
    {
      key: "shares_held",
      header: t("dividends.colSharesHeld", "Shares Held"),
      sortable: true,
      render: (_, r) => (
        <span className="font-mono font-semibold text-neutral-900">
          {r.shares_held.toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      key: "share_percentage",
      header: t("dividends.colSharePercent", "Share %"),
      sortable: true,
      render: (_, r) => (
        <Badge variant="neutral">{r.share_percentage.toFixed(2)}%</Badge>
      ),
    },
    {
      key: "member_id",
      header: t("dividends.colRatePerShare", "Rate / Share"),
      render: () => (
        <span className="font-mono text-xs text-neutral-600">
          ₹{currentSummary.dividendPerShare.toFixed(4)}
        </span>
      ),
    },
    {
      key: "dividend_amount",
      header: t("dividends.colPayableDividend", "Payable Dividend"),
      sortable: true,
      render: (_, r) => (
        <span className="font-mono font-extrabold text-success-700">
          {formatINR(r.dividend_amount)}
        </span>
      ),
    },
  ];

  const viewOptions = [
    { value: "live", label: t("dividends.liveCalculatorOption", "Live Dividend Calculator (New Report)") },
    ...declarations.map((d) => ({
      value: String(d.id),
      label: `${d.declaration_code} — ${d.title} (${formatINR(d.total_profit_pool)})`,
    })),
  ];

  if (isInitialLoading || (isLoading && !livePreview && !activeDeclaration)) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Dividends..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <Breadcrumbs
          items={[
            { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
            { label: t("nav.dividends", "Dividends") },
          ]}
        />

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-neutral-900">
              {t("dividends.title", "Dividend Distribution Report")}
            </h1>
            <p className="text-sm text-neutral-500 mt-0.5">
              {t(
                "dividends.subtitle",
                "Divide society profit proportionally among members by shares held and export the payable statement."
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="h-4 w-4" />}
              onClick={handleExportCsv}
              disabled={filteredAllocations.length === 0}
            >
              {t("dividends.exportCsv", "Export CSV")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={handleExportExcel}
              disabled={filteredAllocations.length === 0}
            >
              {t("dividends.exportExcel", "Export Excel")}
            </Button>
            <Button
              size="sm"
              icon={<FileText className="h-4 w-4" />}
              onClick={handleExportPdf}
              disabled={filteredAllocations.length === 0}
            >
              {t("dividends.exportPdf", "Export PDF")}
            </Button>
          </div>
        </div>

        {/* Report Mode / Saved History Switcher */}
        <div className="bg-white rounded-2xl border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-neutral-900">
                {t("dividends.activeReportView", "Active Report View")}
              </p>
              <p className="text-[11px] text-neutral-500">
                {selectedView === "live"
                  ? t("dividends.livePreviewSub", "Previewing live calculation from current member shareholdings")
                  : `${t("dividends.savedSnapshotSub", "Viewing saved snapshot")}${
                      currentSummary.createdAt ? ` (${formatDateIN(currentSummary.createdAt)})` : ""
                    }`}
              </p>
            </div>
          </div>
          <div className="w-full sm:w-96">
            <Select
              value={selectedView}
              onChange={(e) => setSelectedView(e.target.value)}
              options={viewOptions}
            />
          </div>
        </div>

        {/* Live Calculator Form (when in live mode) */}
        {selectedView === "live" && (
          <form
            onSubmit={handleSaveReport}
            className="bg-white rounded-2xl border border-border p-5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Input
                label={t("dividends.reportTitle", "Report Title")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Annual Dividend Distribution"
                required
              />
              <Input
                label={t("dividends.financialYear", "Financial Year")}
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                placeholder="2025-26"
                required
              />
              <Input
                label={t("dividends.profitPoolLabel", "Total Distributable Profit (₹)")}
                type="number"
                min="0"
                step="0.01"
                value={profitPoolInput}
                onChange={(e) => setProfitPoolInput(e.target.value)}
                placeholder="e.g. 500000"
                required
              />
              <Input
                label={t("dividends.notesOptional", "Notes (Optional)")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="AGM approved dividend pool"
              />
            </div>

            {canDeclare && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border">
                <p className="text-xs text-neutral-500 font-medium">
                  {t(
                    "dividends.formulaHint",
                    "Formula: Member Dividend = Total Profit × (Member Shares / Total Eligible Shares)"
                  )}
                </p>
                <Button
                  type="submit"
                  size="sm"
                  icon={<Save className="h-4 w-4" />}
                  loading={isSaving}
                  disabled={
                    currentSummary.totalEligibleShares <= 0 ||
                    Number(profitPoolInput) <= 0
                  }
                >
                  {t("dividends.saveReport", "Save Dividend Report Snapshot")}
                </Button>
              </div>
            )}
          </form>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-border p-4 flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-blue-50 text-primary-700 flex items-center justify-center shrink-0">
              <PieChart className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">
                {t("dividends.kpiProfitPool", "Distributable Profit Pool")}
              </p>
              <p className="text-xl font-extrabold text-neutral-900 mt-0.5">
                {formatINR(currentSummary.totalProfitPool)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border p-4 flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">
                {t("dividends.kpiEligibleShares", "Eligible Shares")} ({currentSummary.totalMembers}{" "}
                {t("dividends.kpiMembers", "Members")})
              </p>
              <p className="text-xl font-extrabold text-neutral-900 mt-0.5">
                {currentSummary.totalEligibleShares.toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border p-4 flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Percent className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">
                {t("dividends.kpiDividendPerShare", "Dividend Per Share")}
              </p>
              <p className="text-xl font-extrabold text-neutral-900 mt-0.5">
                ₹{currentSummary.dividendPerShare.toFixed(4)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border p-4 flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-success-700 flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">
                {t("dividends.kpiTotalAllocated", "Total Allocated Payable")}
              </p>
              <p className="text-xl font-extrabold text-success-700 mt-0.5">
                {formatINR(currentSummary.totalAllocatedAmount)}
              </p>
            </div>
          </div>
        </div>

        {/* Member-Wise Payable Table */}
        <div className="bg-white rounded-2xl border border-border overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                {t("dividends.tableTitle", "Member-Wise Dividend Payable Statement")}
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {filteredAllocations.length} / {currentSummary.totalMembers}{" "}
                {t("dividends.kpiMembers", "Members")}
              </p>
            </div>
            <div className="w-full sm:w-72">
              <Input
                placeholder={t("dividends.searchPlaceholder", "Search member ID, name, branch...")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
          </div>

          <Table
            columns={columns}
            data={filteredAllocations}
            emptyMessage={
              isLoading
                ? t("dividends.loadingMessage", "Calculating member shareholdings...")
                : t("dividends.emptyMessage", "No active shareholders with shares found.")
            }
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
