"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Modal,
  PageLoader,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import SendLoanNoticeModal, {
  type NoticeTargetLoan,
} from "@/components/loans/SendLoanNoticeModal";
import { tarkaApi } from "@/services/tarkaApi";
import { useLanguage } from "@/context/LanguageContext";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  LoanNoticeRecord,
  LoanNoticeType,
  NpaGoldLoanItem,
  NpaOverviewKpis,
} from "@/types";

type FilterTab = "npa" | "critical" | "watchlist" | "all";

const NOTICE_TYPE_LABEL: Record<LoanNoticeType, string> = {
  reminder: "Overdue Reminder",
  npa_demand: "NPA Demand",
  final_auction: "Final Auction",
};

function getRiskBadge(bucket: NpaGoldLoanItem["risk_bucket"], days: number) {
  if (bucket === "critical") {
    return <Badge variant="error">Critical ({days}d)</Badge>;
  }
  if (bucket === "npa") {
    return <Badge variant="error">NPA ({days}d)</Badge>;
  }
  if (bucket === "watchlist") {
    return <Badge variant="warning">Watchlist ({days}d)</Badge>;
  }
  return <Badge variant="success">Current ({days}d)</Badge>;
}

export default function NpaGoldLoansPage() {
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<NpaOverviewKpis>({
    total_npa_loans: 0,
    critical_loans_count: 0,
    watchlist_count: 0,
    active_disbursed_count: 0,
    total_npa_principal: 0,
    total_npa_interest: 0,
  });
  const [allLoans, setAllLoans] = useState<NpaGoldLoanItem[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>("npa");
  const [search, setSearch] = useState("");
  const [noticeTarget, setNoticeTarget] = useState<NoticeTargetLoan | null>(null);

  const [historyLoan, setHistoryLoan] = useState<NpaGoldLoanItem | null>(null);
  const [historyNotices, setHistoryNotices] = useState<LoanNoticeRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [downloadingNoticeId, setDownloadingNoticeId] = useState<number | null>(null);

  const loadNpaData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tarkaApi.getNpaGoldLoans("all");
      setKpis(res.kpis);
      setAllLoans(res.loans || []);
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Could not load NPA gold loans",
      });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadNpaData();
  }, [loadNpaData]);

  const openNoticeHistory = async (loan: NpaGoldLoanItem) => {
    setHistoryLoan(loan);
    setHistoryLoading(true);
    setHistoryNotices([]);
    try {
      const rows = await tarkaApi.getLoanNotices(loan.id);
      setHistoryNotices(rows || []);
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Could not fetch notice history",
      });
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDownloadPdf = async (notice: LoanNoticeRecord) => {
    setDownloadingNoticeId(notice.id);
    try {
      const blob = await tarkaApi.fetchNoticePdfBlob(notice.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Notice-${notice.notice_number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Could not download notice PDF",
      });
    } finally {
      setDownloadingNoticeId(null);
    }
  };

  const tabCounts = useMemo(() => {
    const npaCount = allLoans.filter(
      (l) => l.risk_bucket === "npa" || l.risk_bucket === "critical"
    ).length;
    const criticalCount = allLoans.filter((l) => l.risk_bucket === "critical").length;
    const watchlistCount = allLoans.filter((l) => l.risk_bucket === "watchlist").length;
    return {
      npa: npaCount,
      critical: criticalCount,
      watchlist: watchlistCount,
      all: allLoans.length,
    };
  }, [allLoans]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allLoans.filter((loan) => {
      if (activeTab === "npa" && loan.risk_bucket !== "npa" && loan.risk_bucket !== "critical") {
        return false;
      }
      if (activeTab === "critical" && loan.risk_bucket !== "critical") {
        return false;
      }
      if (activeTab === "watchlist" && loan.risk_bucket !== "watchlist") {
        return false;
      }
      if (!q) return true;
      return (
        loan.loan_number.toLowerCase().includes(q) ||
        (loan.member_name || "").toLowerCase().includes(q) ||
        (loan.member_code || "").toLowerCase().includes(q) ||
        (loan.member_phone || "").toLowerCase().includes(q)
      );
    });
  }, [allLoans, activeTab, search]);

  const columns: TableColumn<NpaGoldLoanItem>[] = [
    {
      key: "loan_number",
      header: t("npa.colLoanId", "Loan ID"),
      sortable: true,
      render: (val, row) => (
        <div>
          <Link
            href={`/gold-loans/${row.loan_number}`}
            className="font-mono text-xs font-bold text-primary-700 hover:underline"
          >
            {String(val)}
          </Link>
          <p className="text-[11px] text-neutral-500">
            {row.gold_weight_grams}g ({row.gold_purity})
          </p>
        </div>
      ),
    },
    {
      key: "member_name",
      header: t("npa.colBorrower", "Borrower"),
      sortable: true,
      render: (val, row) => (
        <div>
          <p className="font-semibold text-neutral-900">{String(val || "-")}</p>
          <p className="text-[11px] text-neutral-500">
            {row.member_code} • {row.member_phone}
          </p>
        </div>
      ),
    },
    {
      key: "days_overdue",
      header: t("npa.colOverdueStatus", "Overdue Status"),
      sortable: true,
      render: (_, row) => (
        <div className="space-y-1">
          {getRiskBadge(row.risk_bucket, row.days_overdue)}
          <p className="text-[11px] text-neutral-500">
            Rate: {row.effective_monthly_rate}%/mo
          </p>
        </div>
      ),
    },
    {
      key: "outstanding_principal",
      header: t("npa.colPrincipalInterest", "Principal / Interest Due"),
      sortable: true,
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{formatINR(row.outstanding_principal)}</p>
          <p className="text-[11px] font-semibold text-rose-600">
            Int: {formatINR(row.interest_due)}
          </p>
        </div>
      ),
    },
    {
      key: "notice_count",
      header: t("npa.colNoticesIssued", "Notices Issued"),
      sortable: true,
      render: (_, row) =>
        row.notice_count > 0 ? (
          <div>
            <Badge variant="info">{row.notice_count} Sent</Badge>
            <p className="text-[11px] text-neutral-500 mt-1">
              Last: {row.last_notice_at ? formatDateIN(row.last_notice_at.slice(0, 10)) : "-"}
            </p>
          </div>
        ) : (
          <span className="text-xs text-neutral-400">{t("npa.noNoticesYet", "No notices yet")}</span>
        ),
    },
    {
      key: "actions",
      header: t("npa.colActions", "Actions"),
      render: (_, row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="danger"
            icon={<Send className="h-3.5 w-3.5" />}
            onClick={() =>
              setNoticeTarget({
                id: row.id,
                loan_number: row.loan_number,
                member_name: row.member_name,
                member_code: row.member_code,
                member_phone: row.member_phone,
                member_email: row.member_email,
                outstanding_principal: row.outstanding_principal,
                interest_due: row.interest_due,
                days_overdue: row.days_overdue,
              })
            }
          >
            {t("npa.sendNotice", "Send Notice")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<History className="h-3.5 w-3.5" />}
            onClick={() => openNoticeHistory(row)}
          >
            {t("npa.history", "History")}
          </Button>
          <Link href={`/gold-loans/${row.loan_number}`}>
            <Button size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />}>
              {t("npa.view", "View")}
            </Button>
          </Link>
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading NPA & Overdue Loans..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Hero Banner */}
        <div className="rounded-2xl bg-linear-to-r from-rose-900 via-red-800 to-orange-700 p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("goldLoans.title", "Gold Loans"), href: "/gold-loans" },
                { label: t("npa.breadcrumb", "NPA & Notices") },
              ]}
            />
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-6 w-6 text-rose-200" />
              <h1 className="text-2xl font-extrabold">{t("npa.title", "NPA Monitoring & Official Notices")}</h1>
            </div>
            <p className="text-sm text-rose-100">
              {t(
                "npa.subtitle",
                "Track 90+ days Non-Performing Assets, watchlist loans, and issue Email PDF + App Push notices."
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              className="bg-white/15 border-white/25 text-white hover:bg-white/25 font-bold"
              icon={<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />}
              onClick={loadNpaData}
            >
              {t("npa.refresh", "Refresh")}
            </Button>
            <Link href="/gold-loans">
              <Button
                className="bg-white text-rose-900 hover:bg-rose-50 font-bold shadow-sm"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                {t("npa.backToGoldLoans", "Back to Gold Loans")}
              </Button>
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-800 mb-1.5">
              <ShieldAlert className="h-4 w-4" />
              <span>{t("npa.kpiNpaAccounts", "NPA Accounts (90+ Days)")}</span>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{kpis.total_npa_loans}</p>
            <p className="text-xs text-rose-700 mt-1">
              {kpis.critical_loans_count} {t("npa.kpiCriticalSub", "Critical (180+ days)")}
            </p>
          </div>

          <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-red-800 mb-1.5">
              <AlertTriangle className="h-4 w-4" />
              <span>{t("npa.kpiPrincipalAtRisk", "NPA Principal at Risk")}</span>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">
              {formatINR(kpis.total_npa_principal)}
            </p>
            <p className="text-xs text-neutral-600 mt-1">{t("npa.kpiPrincipalAtRiskSub", "Across 90+ days overdue loans")}</p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 mb-1.5">
              <FileText className="h-4 w-4" />
              <span>{t("npa.kpiAccruedInterest", "Accrued NPA Interest")}</span>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">
              {formatINR(kpis.total_npa_interest)}
            </p>
            <p className="text-xs text-neutral-600 mt-1">{t("npa.kpiAccruedInterestSub", "Pending interest recovery")}</p>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-800 mb-1.5">
              <Clock className="h-4 w-4" />
              <span>{t("npa.kpiWatchlist", "Watchlist (31–89 Days)")}</span>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{kpis.watchlist_count}</p>
            <p className="text-xs text-neutral-600 mt-1">
              {kpis.active_disbursed_count} {t("npa.kpiWatchlistSub", "total active disbursed loans")}
            </p>
          </div>
        </div>

        {/* Filter Tabs + Search + Table */}
        <Card className="rounded-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "npa", label: `${t("npa.tabNpa", "NPA (90+ Days)")} (${tabCounts.npa})` },
                  { id: "critical", label: `${t("npa.tabCritical", "Critical (180+ Days)")} (${tabCounts.critical})` },
                  { id: "watchlist", label: `${t("npa.tabWatchlist", "Watchlist (31–89 Days)")} (${tabCounts.watchlist})` },
                  { id: "all", label: `${t("npa.tabAll", "All Active Disbursed")} (${tabCounts.all})` },
                ] as { id: FilterTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-rose-700 text-white shadow-xs"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("npa.searchPlaceholder", "Search loan no, member, phone...")}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>

          <Table
            data={filteredLoans}
            columns={columns}
            emptyMessage={
              loading
                ? "Loading active disbursed gold loans..."
                : activeTab === "npa"
                  ? "No loans have crossed 90+ days overdue. Switch to 'All Active Disbursed' to inspect or send a reminder notice."
                  : "No matching gold loans found in this category."
            }
          />
        </Card>
      </div>

      {/* Send Notice Modal */}
      <SendLoanNoticeModal
        loan={noticeTarget}
        onClose={() => setNoticeTarget(null)}
        onSuccess={() => loadNpaData()}
      />

      {/* Notice History Modal */}
      <Modal
        isOpen={Boolean(historyLoan)}
        onClose={() => setHistoryLoan(null)}
        title={t("npa.historyTitle", "Notice History")}
        subtitle={
          historyLoan
            ? `${historyLoan.loan_number} • ${historyLoan.member_name} (${historyLoan.member_code})`
            : ""
        }
        icon={<History className="h-5 w-5" />}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setHistoryLoan(null)}>
            {t("npa.close", "Close")}
          </Button>
        }
      >
        {historyLoading ? (
          <p className="text-sm text-neutral-500 py-6 text-center">Loading notice history...</p>
        ) : historyNotices.length === 0 ? (
          <p className="text-sm text-neutral-500 py-6 text-center">
            No notices have been issued for this loan yet.
          </p>
        ) : (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
            {historyNotices.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-neutral-900">
                      {n.notice_number}
                    </span>
                    <Badge
                      variant={
                        n.notice_type === "final_auction"
                          ? "error"
                          : n.notice_type === "npa_demand"
                            ? "warning"
                            : "info"
                      }
                    >
                      {NOTICE_TYPE_LABEL[n.notice_type] || n.notice_type}
                    </Badge>
                    <Badge
                      variant={
                        n.email_status === "sent"
                          ? "success"
                          : n.email_status === "failed"
                            ? "error"
                            : "neutral"
                      }
                    >
                      Email: {n.email_status}
                    </Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={downloadingNoticeId === n.id}
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => handleDownloadPdf(n)}
                  >
                    {t("npa.downloadPdf", "Download PDF")}
                  </Button>
                </div>

                <p className="text-sm font-bold text-neutral-900">{n.subject}</p>
                <p className="text-xs text-neutral-600 whitespace-pre-line">{n.message}</p>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-neutral-500 border-t border-neutral-200/70">
                  <span>Sent: {formatDateIN(n.sent_at.slice(0, 10))}</span>
                  <span>By: {n.sent_by_name || n.sent_by_role || "Staff"}</span>
                  <span>Overdue at send: {n.days_overdue_at_send} days</span>
                  <span>
                    Dues: {formatINR(Number(n.outstanding_principal_at_send) + Number(n.interest_due_at_send))}
                  </span>
                </div>
                {n.email_error && (
                  <p className="text-[11px] text-rose-600 font-medium">
                    Email error: {n.email_error}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
