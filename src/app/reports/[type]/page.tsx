"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, FileText, Search } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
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

export default function ReportDetailPage() {
  const params = useParams<{ type: string }>();
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [liveRows, setLiveRows] = useState<Array<Record<string, unknown>> | null>(null);
  const [liveMeta, setLiveMeta] = useState<ReportTileMeta | null>(null);

  const reportType: ReportTypeId =
    REPORT_TILES.some((tile) => tile.id === params.type) ? (params.type as ReportTypeId) : "kyc";
  const fallbackMeta = REPORT_TILES.find((tile) => tile.id === reportType) || REPORT_TILES[0];
  const meta = liveMeta || fallbackMeta;

  useEffect(() => {
    if (!isBackendSession) {
      setLiveRows(null);
      setLiveMeta(null);
      return;
    }

    let cancelled = false;
    Promise.all([
      tarkaApi.getReportByType(reportType),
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
      });

    return () => {
      cancelled = true;
    };
  }, [isBackendSession, reportType, addToast]);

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
        (c) =>
          !q ||
          c.fullName.toLowerCase().includes(q) ||
          c.memberId.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      ),
    [customersData, q]
  );

  const filteredShares = useMemo(
    () =>
      sharesData.filter(
        (s) =>
          !q ||
          s.certificateNo.toLowerCase().includes(q) ||
          s.memberName.toLowerCase().includes(q) ||
          s.memberId.toLowerCase().includes(q)
      ),
    [sharesData, q]
  );

  const filteredFds = useMemo(
    () =>
      fdsData.filter(
        (f) =>
          !q ||
          f.fdNumber.toLowerCase().includes(q) ||
          f.memberName.toLowerCase().includes(q) ||
          f.memberId.toLowerCase().includes(q)
      ),
    [fdsData, q]
  );

  const filteredGold = useMemo(
    () =>
      goldData.filter(
        (g) =>
          !q ||
          g.loanNo.toLowerCase().includes(q) ||
          g.memberName.toLowerCase().includes(q) ||
          g.memberId.toLowerCase().includes(q)
      ),
    [goldData, q]
  );

  const filteredLedger = useMemo(
    () =>
      ledgerData.filter(
        (l) =>
          !q ||
          l.voucherNo.toLowerCase().includes(q) ||
          l.accountHead.toLowerCase().includes(q) ||
          l.particulars.toLowerCase().includes(q)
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
    {
      key: "kycStatus",
      header: "KYC Status",
      render: (v) => (
        <Badge dot variant={v === "Verified" ? "success" : v === "Pending" ? "warning" : "error"}>
          {String(v)}
        </Badge>
      ),
    },
  ];

  const shareColumns: TableColumn<SharePurchaseRecord>[] = [
    { key: "certificateNo", header: "Certificate", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "memberName", header: "Member", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "shares", header: "Shares" },
    { key: "totalAmount", header: "Amount", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "purchaseDate", header: "Date", render: (v) => formatDateIN(String(v)) },
    { key: "status", header: "Status", render: (v) => <Badge dot variant={v === "Allotted" ? "success" : "warning"}>{String(v)}</Badge> },
  ];

  const fdColumns: TableColumn<FixedDepositRecord>[] = [
    { key: "fdNumber", header: "FD No", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "memberName", header: "Member", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "principal", header: "Principal", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "interestRatePA", header: "Rate", render: (v) => `${v}% P.A.` },
    { key: "maturityDate", header: "Maturity Date", render: (v) => formatDateIN(String(v)) },
    { key: "status", header: "Status", render: (v) => <Badge dot variant={v === "Active" ? "success" : "info"}>{String(v)}</Badge> },
  ];

  const goldColumns: TableColumn<GoldLoanRecord>[] = [
    { key: "loanNo", header: "Loan No", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "memberName", header: "Member", render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "purity", header: "Purity" },
    { key: "grossWeightGrams", header: "Weight", render: (v) => `${v} g` },
    { key: "outstandingPrincipal", header: "Outstanding", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "monthlyInterestDue", header: "Monthly Interest", render: (v) => formatINR(Number(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => <Badge dot variant={v === "Active" ? "success" : v === "Overdue" ? "error" : "warning"}>{String(v)}</Badge>,
    },
  ];

  const ledgerColumns: TableColumn<LedgerEntryRecord>[] = [
    { key: "voucherNo", header: "Entry No", render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span> },
    { key: "date", header: "Date", render: (v) => formatDateIN(String(v)) },
    { key: "accountHead", header: "Account", render: (v) => <span className="font-semibold">{String(v)}</span> },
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
              <p className="text-xs font-bold text-neutral-700">Total Records</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{meta.recordCount}</p>
            <p className="text-xs text-neutral-500 mt-1">Available in this report</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">{meta.highlightLabel}</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{meta.highlightValue}</p>
            <p className="text-xs text-neutral-500 mt-1">Key figure for {meta.title}</p>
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

        <Card className="rounded-2xl">
          <Input
            placeholder={`Search ${meta.title}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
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

          {reportType === "kyc" && <Table data={filteredCustomers} columns={kycColumns} pageSize={10} />}
          {reportType === "shares" && <Table data={filteredShares} columns={shareColumns} pageSize={10} />}
          {reportType === "fd" && <Table data={filteredFds} columns={fdColumns} pageSize={10} />}
          {reportType === "gold" && <Table data={filteredGold} columns={goldColumns} pageSize={10} />}
          {reportType === "ledger" && <Table data={filteredLedger} columns={ledgerColumns} pageSize={10} />}
        </Card>
      </div>
    </DashboardLayout>
  );
}
