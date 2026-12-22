"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  PageLoader,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { exportToCsv, exportToExcel, exportToPdf } from "@/lib/reportExport";
import {
  buildReportExportPayload,
  REPORT_TILES,
  type ReportTileMeta,
  type ReportTypeId,
} from "@/lib/reportsMeta";
import { tarkaApi } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CustomerRecord,
  FixedDepositRecord,
  GoldLoanRecord,
  LedgerEntryRecord,
  SharePurchaseRecord,
} from "@/types";

interface ReportFilters {
  fromDate: string;
  toDate: string;
  status: string;
}

const EMPTY_REPORT_FILTERS: ReportFilters = { fromDate: "", toDate: "", status: "" };

const REPORT_STATUS_OPTIONS: Partial<Record<ReportTypeId, Array<{ value: string; label: string }>>> = {
  kyc: [
    { value: "verified", label: "Verified" },
    { value: "pending", label: "Pending" },
    { value: "rejected", label: "Rejected" },
  ],
  fd: [
    { value: "active", label: "Active" },
    { value: "matured_closed", label: "Matured" },
    { value: "premature_closed", label: "Premature closed" },
  ],
  gold: [
    { value: "active", label: "Active" },
    { value: "pending", label: "Pending review" },
    { value: "closed", label: "Closed" },
  ],
};

function matchesSearch(query: string, ...values: unknown[]): boolean {
  return !query || values.some((value) => String(value ?? "").toLowerCase().includes(query));
}

export default function ReportDetailPage() {
  const params = useParams<{ type: string }>();
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [liveRows, setLiveRows] = useState<Array<Record<string, unknown>> | null>(null);
  const [liveMeta, setLiveMeta] = useState<ReportTileMeta | null>(null);
  const [draftFilters, setDraftFilters] = useState<ReportFilters>(EMPTY_REPORT_FILTERS);
  const [filters, setFilters] = useState<ReportFilters>(EMPTY_REPORT_FILTERS);
  const [isLoading, setIsLoading] = useState(true);

  const reportType: ReportTypeId =
    REPORT_TILES.some((tile) => tile.id === params.type) ? (params.type as ReportTypeId) : "kyc";
  const fallbackMeta = REPORT_TILES.find((tile) => tile.id === reportType) || REPORT_TILES[0];
  const meta = liveMeta || fallbackMeta;

  useEffect(() => {
    if (!isBackendSession) {
      setLiveRows(null);
      setLiveMeta(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLiveRows(null);
    Promise.all([
      tarkaApi.getReportByType(reportType, {
        from_date: filters.fromDate || undefined,
        to_date: filters.toDate || undefined,
        status: filters.status || undefined,
      }),
      tarkaApi.getReportsSummary().catch(() => null),
    ])
      .then(([reportRes, summaryTiles]) => {
        if (cancelled) return;
        setLiveRows(reportRes.rows || []);
        const matched = summaryTiles?.find((tile) => tile.id === reportType);
        if (matched) setLiveMeta(matched);
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load report data",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isBackendSession, reportType, filters, addToast]);

  const customersData: CustomerRecord[] =
    reportType === "kyc" ? ((liveRows || []) as unknown as CustomerRecord[]) : [];
  const sharesData: SharePurchaseRecord[] =
    reportType === "shares" ? ((liveRows || []) as unknown as SharePurchaseRecord[]) : [];
  const fdsData: FixedDepositRecord[] =
    reportType === "fd" ? ((liveRows || []) as unknown as FixedDepositRecord[]) : [];
  const goldData: GoldLoanRecord[] =
    reportType === "gold" ? ((liveRows || []) as unknown as GoldLoanRecord[]) : [];
  const ledgerData: LedgerEntryRecord[] =
    reportType === "ledger" ? ((liveRows || []) as unknown as LedgerEntryRecord[]) : [];

  const q = search.trim().toLowerCase();

  const filteredCustomers = useMemo(
    () =>
      customersData.filter(
        (c) => matchesSearch(q, c.fullName, c.memberId, c.phone, c.email, c.branch, c.kycStatus)
      ),
    [customersData, q]
  );

  const filteredShares = useMemo(
    () =>
      sharesData.filter(
        (s) => matchesSearch(q, s.certificateNo, s.memberName, s.memberId, s.paymentMode, s.status)
      ),
    [sharesData, q]
  );

  const filteredFds = useMemo(
    () =>
      fdsData.filter(
        (f) => matchesSearch(q, f.fdNumber, f.memberName, f.memberId, f.productName, f.status)
      ),
    [fdsData, q]
  );

  const filteredGold = useMemo(
    () =>
      goldData.filter(
        (g) => matchesSearch(q, g.loanNo, g.memberName, g.memberId, g.phone, g.status, g.ornamentSummary)
      ),
    [goldData, q]
  );

  const filteredLedger = useMemo(
    () =>
      ledgerData.filter(
        (l) => matchesSearch(q, l.voucherNo, l.accountHead, l.subLedger, l.particulars, l.ledgerCategory, l.branch)
      ),
    [ledgerData, q]
  );

  const handleExport = async (format: "pdf" | "excel" | "csv") => {
    const activeRows =
      reportType === "kyc"
        ? filteredCustomers.map((r) => ({ ...r }))
        : reportType === "shares"
        ? filteredShares.map((r) => ({ ...r }))
        : reportType === "fd"
        ? filteredFds.map((r) => ({ ...r }))
        : reportType === "gold"
        ? filteredGold.map((r) => ({ ...r }))
        : filteredLedger.map((r) => ({ ...r }));

    const payload = buildReportExportPayload(reportType, activeRows);
    if (format === "pdf") await exportToPdf(payload.filename, payload.title, payload.columns, payload.rows);
    if (format === "excel") exportToExcel(payload.filename, reportType.toUpperCase(), payload.columns, payload.rows);
    if (format === "csv") exportToCsv(payload.filename, payload.columns, payload.rows);
    addToast({ type: "success", message: `Exported ${payload.title} as ${format.toUpperCase()}` });
  };

  const kycColumns: TableColumn<CustomerRecord>[] = [
    { key: "memberId", header: "Member ID", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "fullName", header: "Member Name", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "phone", header: "Phone" },
    { key: "email", header: "Email" },
    { key: "branch", header: "Branch" },
    { key: "joinedAt", header: "Member Since", render: (v) => formatDateIN(String(v ?? "")) },
    {
      key: "kycStatus",
      header: "KYC Status",
      render: (v) => (
        <Badge dot variant={v === "Verified" ? "success" : v === "Pending" ? "warning" : "error"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "accountStatus",
      header: "Account",
      render: (v) => <Badge dot variant={v === "Active" ? "success" : "error"}>{String(v)}</Badge>,
    },
    { key: "aadhaarMasked", header: "Aadhaar Document" },
    { key: "panMasked", header: "PAN Document" },
  ];

  const shareColumns: TableColumn<SharePurchaseRecord>[] = [
    { key: "certificateNo", header: "Certificate", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "memberId", header: "Member ID" },
    { key: "memberName", header: "Member Name", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "shares", header: "Shares" },
    { key: "faceValue", header: "Price per Share", render: (v) => formatINR(Number(v)) },
    { key: "totalAmount", header: "Total Amount", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "purchaseDate", header: "Date", render: (v) => formatDateIN(String(v)) },
    { key: "paymentMode", header: "Payment Method" },
    { key: "status", header: "Status", render: (v) => <Badge dot variant={v === "Allotted" ? "success" : "warning"}>{String(v)}</Badge> },
  ];

  const fdColumns: TableColumn<FixedDepositRecord>[] = [
    { key: "fdNumber", header: "FD No", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "memberId", header: "Member ID" },
    { key: "memberName", header: "Member Name", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "principal", header: "Principal", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "interestRatePA", header: "Interest Rate", render: (v) => `${v}% P.A.` },
    { key: "tenureMonths", header: "Tenure", render: (v) => `${v} months` },
    { key: "maturityAmount", header: "Maturity Amount", render: (v) => formatINR(Number(v)) },
    { key: "startDate", header: "Start Date", render: (v) => formatDateIN(String(v ?? "")) },
    { key: "maturityDate", header: "Maturity Date", render: (v) => formatDateIN(String(v)) },
    { key: "status", header: "Status", render: (v) => <Badge dot variant={v === "Active" ? "success" : "info"}>{String(v)}</Badge> },
  ];

  const goldColumns: TableColumn<GoldLoanRecord>[] = [
    { key: "loanNo", header: "Loan No", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "memberId", header: "Member ID" },
    { key: "memberName", header: "Member Name", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "ornamentSummary", header: "Pledged Item" },
    { key: "purity", header: "Purity" },
    { key: "grossWeightGrams", header: "Gold Weight", render: (v) => `${v} g` },
    { key: "sanctionedAmount", header: "Sanctioned Amount", render: (v) => formatINR(Number(v)) },
    { key: "outstandingPrincipal", header: "Outstanding", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "interestRatePA", header: "Interest Rate", render: (v) => `${v}% P.A.` },
    { key: "monthlyInterestDue", header: "Monthly Interest", render: (v) => formatINR(Number(v)) },
    { key: "nextDueDate", header: "Next Due Date", render: (v) => formatDateIN(String(v ?? "")) },
    {
      key: "status",
      header: "Status",
      render: (v) => <Badge dot variant={v === "Active" ? "success" : v === "Overdue" ? "error" : "warning"}>{String(v)}</Badge>,
    },
  ];

  const ledgerColumns: TableColumn<LedgerEntryRecord>[] = [
    { key: "voucherNo", header: "Entry No", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "date", header: "Date", render: (v) => formatDateIN(String(v)) },
    { key: "ledgerCategory", header: "Category", render: (v) => String(v).replace(/_/g, " ") },
    { key: "accountHead", header: "Account Head", render: (v) => <span className="font-semibold">{String(v)}</span> },
    { key: "subLedger", header: "Sub-ledger" },
    { key: "particulars", header: "Particulars" },
    {
      key: "type",
      header: "Direction",
      render: (v) => (
        <Badge dot variant={v === "Credit" ? "success" : "warning"}>
          {v === "Credit" ? "Money In" : "Money Out"}
        </Badge>
      ),
    },
    { key: "amount", header: "Amount", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "branch", header: "Branch" },
  ];

  const visibleCount =
    reportType === "kyc"
      ? filteredCustomers.length
      : reportType === "shares"
      ? filteredShares.length
      : reportType === "fd"
      ? filteredFds.length
      : reportType === "gold"
      ? filteredGold.length
      : filteredLedger.length;
  const statusOptions = REPORT_STATUS_OPTIONS[reportType] || [];

  const applyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draftFilters.fromDate && draftFilters.toDate && draftFilters.fromDate > draftFilters.toDate) {
      addToast({ type: "error", message: "The start date must be on or before the end date." });
      return;
    }
    setFilters({ ...draftFilters });
  };

  const resetFilters = () => {
    setDraftFilters(EMPTY_REPORT_FILTERS);
    setFilters(EMPTY_REPORT_FILTERS);
    setSearch("");
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Report..." />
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
                { label: t("reports.title", "Reports & Exports"), href: "/reports" },
                { label: meta.title },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{meta.title}</h1>
            <p className="text-sm text-blue-100">{meta.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link href="/reports">
              <Button
                size="sm"
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                All Report Tiles
              </Button>
            </Link>
            <Button
              size="sm"
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold"
              icon={<FileText className="h-4 w-4" />}
              onClick={() => handleExport("pdf")}
            >
              {t("common.exportPdf", "Export PDF")}
            </Button>
            <Button
              size="sm"
              className="bg-emerald-500 text-white hover:bg-emerald-600 font-bold"
              icon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => handleExport("excel")}
            >
              {t("common.exportExcel", "Export Excel")}
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
              icon={<Download className="h-4 w-4" />}
              onClick={() => handleExport("csv")}
            >
              {t("common.exportCsv", "Export CSV")}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-100 text-primary-700">
                <FileText className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Report Total</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{meta.recordCount}</p>
            <p className="text-xs text-neutral-500 mt-1">Before the current filters</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">{meta.highlightLabel}</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{meta.highlightValue}</p>
            <p className="text-xs text-neutral-500 mt-1">Overall figure before filtering</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-amber-100 text-amber-700">
                <Download className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Showing Rows</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{visibleCount}</p>
            <p className="text-xs text-neutral-500 mt-1">Ready for PDF, Excel &amp; CSV</p>
          </div>
        </div>

        <Card className="rounded-2xl space-y-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-900">Find and filter records</h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Search within the report or narrow results by date and status.
            </p>
          </div>
          <form onSubmit={applyFilters} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
            <div className="xl:col-span-2">
              <Input
                label="Search"
                placeholder={`Search ${meta.title}...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <label className="space-y-1 text-xs font-semibold text-neutral-700">
              From date
              <input
                type="date"
                value={draftFilters.fromDate}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, fromDate: event.target.value }))
                }
                className="h-10 w-full rounded-xl border border-border-light bg-white px-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-neutral-700">
              To date
              <input
                type="date"
                value={draftFilters.toDate}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, toDate: event.target.value }))
                }
                className="h-10 w-full rounded-xl border border-border-light bg-white px-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
              />
            </label>
            {statusOptions.length > 0 && (
              <label className="space-y-1 text-xs font-semibold text-neutral-700">
                Status
                <select
                  value={draftFilters.status}
                  onChange={(event) =>
                    setDraftFilters((current) => ({ ...current, status: event.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-border-light bg-white px-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
                >
                  <option value="">All statuses</option>
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex items-end gap-2">
              <Button type="submit" fullWidth disabled={isLoading}>
                Apply
              </Button>
              <Button
                type="button"
                variant="outline"
                icon={<RotateCcw className="h-4 w-4" />}
                onClick={resetFilters}
                aria-label="Reset filters"
                title="Reset filters"
              />
            </div>
          </form>
        </Card>

        <Card className="rounded-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border-light">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                {meta.title} ({visibleCount})
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">{meta.subtitle}</p>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-neutral-500">Loading report records…</div>
          ) : (
            <>
              {reportType === "kyc" && <Table data={filteredCustomers} columns={kycColumns} emptyMessage="No members match these filters." pageSize={10} />}
              {reportType === "shares" && <Table data={filteredShares} columns={shareColumns} emptyMessage="No share purchases match these filters." pageSize={10} />}
              {reportType === "fd" && <Table data={filteredFds} columns={fdColumns} emptyMessage="No fixed deposits match these filters." pageSize={10} />}
              {reportType === "gold" && <Table data={filteredGold} columns={goldColumns} emptyMessage="No gold loans match these filters." pageSize={10} />}
              {reportType === "ledger" && <Table data={filteredLedger} columns={ledgerColumns} emptyMessage="No ledger entries match these filters." pageSize={10} />}
            </>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}
