"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Banknote, CheckCircle2, Coins, Eye, Pencil, Plus, RefreshCw, Search, ShieldAlert, UserCheck } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  BulkGoldLoanPayModal,
  isLoanPayable,
  type BulkLoanActionMode,
} from "@/components/loans/BulkGoldLoanPayModal";
import { EmiPaymentRequestsPanel } from "@/components/loans/EmiPaymentRequestsPanel";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  PageLoader,
  Table,
  TrendChartCard,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapBackendEmployee, mapBackendGoldLoan, tarkaApi, type BackendTrendPoint } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { EmployeeRecord, GoldLoanPaymentChangeRequest, GoldLoanRecord } from "@/types";

const getDisbursementFY = (disbursedAt?: string | null, loanNo?: string | null): string => {
  const ln = String(loanNo || "").toUpperCase();
  if (ln.startsWith("GLPEO-")) {
    return "PEOCIET MAIN";
  }
  const prefixMatch = ln.match(/^GL(\d{2})(\d{2})-/);
  if (prefixMatch) {
    return `MGF ${prefixMatch[1]}-${prefixMatch[2]}`;
  }
  if (!disbursedAt) return "Pending";
  const d = new Date(disbursedAt);
  if (Number.isNaN(d.getTime())) return "Pending";
  const year = d.getFullYear();
  const month = d.getMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const startShort = String(startYear % 100).padStart(2, "0");
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `MGF ${startShort}-${endShort}`;
};

export default function GoldLoansPage() {
  const router = useRouter();
  const { isBackendSession, user } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [loans, setLoans] = useState<GoldLoanRecord[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<GoldLoanPaymentChangeRequest[]>([]);
  const [trendData, setTrendData] = useState<{ weekly: BackendTrendPoint[]; monthly: BackendTrendPoint[] }>({
    weekly: [],
    monthly: [],
  });
  const [search, setSearch] = useState("");
  const [selectedFY, setSelectedFY] = useState<string>("ALL");
  const [assignmentFilter, setAssignmentFilter] = useState<"ALL" | "UNASSIGNED" | "ASSIGNED" | "OVERDUE">("ALL");
  const [cashiers, setCashiers] = useState<Array<{ id: number; name: string; role: string; designation: string }>>([]);
  const [assignTargets, setAssignTargets] = useState<GoldLoanRecord[]>([]);
  const [assignCashierId, setAssignCashierId] = useState<string>("");
  const [assignNote, setAssignNote] = useState<string>("");
  const [assignCollectionAmount, setAssignCollectionAmount] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);
  const [selectedLoanIds, setSelectedLoanIds] = useState<string[]>([]);
  const [bulkPayModalOpen, setBulkPayModalOpen] = useState(false);
  const [bulkPayDefaultMode, setBulkPayDefaultMode] = useState<BulkLoanActionMode>("interest_only");
  const [rates, setRates] = useState({
    rate22KPerGram: 0,
    rate20KPerGram: 0,
    rate18KPerGram: 0,
    updatedAt: "—",
    source: "Tarka Backend Config",
  });
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [rateDraft, setRateDraft] = useState({
    rate22KPerGram: "",
    rate20KPerGram: "",
    rate18KPerGram: "",
    baseMonthlyRate: "2",
    overdueMonthlyRate: "2.5",
    overdueDaysThreshold: "180",
    secondOverdueMonthlyRate: "3",
    secondOverdueDaysThreshold: "365",
    minPrincipalPayment: "500",
    processingFeePercent: "0.5",
  });

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      tarkaApi.getGoldLoans(),
      tarkaApi.getGoldLoanConfig(),
      tarkaApi.getAnalyticsTrends("gold_loans").catch(() => null),
      tarkaApi.getGoldLoanPaymentRequests({ status: "pending" }).catch(() => []),
    ])
      .then(([loanRows, cfg, trends, reqRows]) => {
        if (cancelled) return;
        setLoans(loanRows.map(mapBackendGoldLoan));
        setPaymentRequests(reqRows);
        if (trends) setTrendData({ weekly: trends.weekly, monthly: trends.monthly });
        if (cfg?.rates_by_purity) {
          setRates({
            rate22KPerGram: cfg.rates_by_purity["22K"],
            rate20KPerGram: cfg.rates_by_purity["20K"],
            rate18KPerGram: cfg.rates_by_purity["18K"],
            updatedAt: cfg.updated_at ? formatDateIN(cfg.updated_at) : "Live Backend Config",
            source: "Tarka Backend Config",
          });
          setRateDraft((prev) => ({
            ...prev,
            baseMonthlyRate: String(cfg.base_monthly_rate ?? 2),
            overdueMonthlyRate: String(cfg.overdue_monthly_rate ?? 2.5),
            overdueDaysThreshold: String(cfg.overdue_days_threshold ?? 180),
            secondOverdueMonthlyRate: String(cfg.second_overdue_monthly_rate ?? 3),
            secondOverdueDaysThreshold: String(cfg.second_overdue_days_threshold ?? 365),
            minPrincipalPayment: String(cfg.min_principal_payment ?? 500),
            processingFeePercent: String(cfg.processing_fee_percent ?? 0.5),
          }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load gold loans from backend",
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

  const refreshGoldLoansAndRequests = async () => {
    if (!isBackendSession) return;
    try {
      const [loanRows, reqRows] = await Promise.all([
        tarkaApi.getGoldLoans(),
        tarkaApi.getGoldLoanPaymentRequests({ status: "pending" }).catch(() => []),
      ]);
      setLoans(loanRows.map(mapBackendGoldLoan));
      setPaymentRequests(reqRows);
    } catch {
      // ignore refresh error
    }
  };

  const openRateModal = () => {
    setRateDraft((prev) => ({
      ...prev,
      rate22KPerGram: String(rates.rate22KPerGram),
      rate20KPerGram: String(rates.rate20KPerGram),
      rate18KPerGram: String(rates.rate18KPerGram),
    }));
    setIsRateModalOpen(true);
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    const r22 = Number(rateDraft.rate22KPerGram);
    const r20 = Number(rateDraft.rate20KPerGram);
    const r18 = Number(rateDraft.rate18KPerGram);
    if (r22 <= 0 || r20 <= 0 || r18 <= 0) {
      addToast({ type: "error", message: "Please enter valid gold rates greater than 0" });
      return;
    }

    if (isBackendSession) {
      try {
        const updated = await tarkaApi.updateGoldLoanConfig({
          base_weight_grams: 1,
          base_price: r22,
          rates_by_purity: {
            "22K": r22,
            "20K": r20,
            "18K": r18,
          },
          base_monthly_rate: Number(rateDraft.baseMonthlyRate) || 2,
          overdue_monthly_rate: Number(rateDraft.overdueMonthlyRate) || 2.5,
          overdue_days_threshold: Number(rateDraft.overdueDaysThreshold) || 180,
          second_overdue_monthly_rate: Number(rateDraft.secondOverdueMonthlyRate) || 3,
          second_overdue_days_threshold: Number(rateDraft.secondOverdueDaysThreshold) || 365,
          min_principal_payment: Number(rateDraft.minPrincipalPayment) || 500,
          processing_fee_percent: Number(rateDraft.processingFeePercent) >= 0 ? Number(rateDraft.processingFeePercent) : 0.5,
        });
        setRates({
          rate22KPerGram: updated.rates_by_purity["22K"],
          rate20KPerGram: updated.rates_by_purity["20K"],
          rate18KPerGram: updated.rates_by_purity["18K"],
          updatedAt: "Just now",
          source: "Tarka Backend Config",
        });
        setIsRateModalOpen(false);
        addToast({ type: "success", message: "Gold rate updated in backend (24K base rate)" });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to update gold rate",
        });
      }
      return;
    }

    const next = {
      rate22KPerGram: r22,
      rate20KPerGram: r20,
      rate18KPerGram: r18,
      updatedAt: `Updated ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`,
      source: "Manual Society Rate Override",
    };
    setRates(next);
    setIsRateModalOpen(false);
    addToast({ type: "success", message: "Today's gold rates updated" });
  };

  const fyCounts = loans.reduce<Record<string, number>>((acc, loan) => {
    const fy = getDisbursementFY(loan.disbursedAt, loan.loanNo);
    acc[fy] = (acc[fy] || 0) + 1;
    return acc;
  }, {});
  const defaultMGFs = ["MGF 24-25", "MGF 25-26", "MGF 26-27", "PEOCIET MAIN"];
  const availableFYs = Array.from(new Set([...defaultMGFs, ...Object.keys(fyCounts)])).sort();

  const fyScopedLoans =
    selectedFY === "ALL"
      ? loans
      : loans.filter((loan) => getDisbursementFY(loan.disbursedAt, loan.loanNo) === selectedFY);

  const filtered = fyScopedLoans.filter((loan) => {
    const matchesSearch =
      loan.loanNo.toLowerCase().includes(search.toLowerCase()) ||
      (loan.fileNo || "").toLowerCase().includes(search.toLowerCase()) ||
      loan.memberName.toLowerCase().includes(search.toLowerCase()) ||
      loan.memberId.toLowerCase().includes(search.toLowerCase());
    const matchesAssignment =
      assignmentFilter === "ALL"
        ? true
        : assignmentFilter === "UNASSIGNED"
          ? !loan.assignedCashierId
          : assignmentFilter === "ASSIGNED"
            ? Boolean(loan.assignedCashierId)
            : Boolean(loan.isOverdue || loan.status === "Overdue");
    return matchesSearch && matchesAssignment;
  });

  const payableFilteredLoans = filtered.filter(isLoanPayable);
  const selectedLoans = loans.filter((l) => selectedLoanIds.includes(l.id) && isLoanPayable(l));
  const allFilteredSelected =
    payableFilteredLoans.length > 0 &&
    payableFilteredLoans.every((l) => selectedLoanIds.includes(l.id));

  const toggleLoanSelection = (loanId: string) => {
    setSelectedLoanIds((prev) =>
      prev.includes(loanId) ? prev.filter((id) => id !== loanId) : [...prev, loanId]
    );
  };

  const toggleAllFiltered = () => {
    const filteredIds = payableFilteredLoans.map((l) => l.id);
    if (allFilteredSelected) {
      setSelectedLoanIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedLoanIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const openAssignModalForLoans = async (targets: GoldLoanRecord[]) => {
    if (targets.length === 0) return;
    setAssignTargets(targets);
    if (targets.length === 1) {
      setAssignCashierId(targets[0].assignedCashierId ? String(targets[0].assignedCashierId) : "");
      setAssignNote(targets[0].assignmentNote || "");
      setAssignCollectionAmount(
        targets[0].assignedCollectionAmount ? String(targets[0].assignedCollectionAmount) : ""
      );
    } else {
      setAssignCashierId("");
      setAssignNote("");
      setAssignCollectionAmount("");
    }
    if (cashiers.length === 0) {
      try {
        const list = await tarkaApi.getAssignableCashiers();
        setCashiers(list);
      } catch {
        // ignore
      }
    }
  };

  const handleOpenAssignSingle = (row: GoldLoanRecord) => {
    void openAssignModalForLoans([row]);
  };

  const columns: TableColumn<GoldLoanRecord>[] = [
    {
      key: "_select",
      width: "40px",
      header: (
        <input
          type="checkbox"
          aria-label="Select all payable loans"
          checked={allFilteredSelected}
          disabled={payableFilteredLoans.length === 0}
          onChange={toggleAllFiltered}
          className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-40"
        />
      ),
      render: (_, row) => {
        const payable = isLoanPayable(row);
        return (
          <input
            type="checkbox"
            aria-label={`Select ${row.loanNo}`}
            checked={selectedLoanIds.includes(row.id)}
            disabled={!payable}
            onClick={(e) => e.stopPropagation()}
            onChange={() => toggleLoanSelection(row.id)}
            className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          />
        );
      },
    },
    {
      key: "loanNo",
      header: t("goldLoans.colLoanKhata", "Loan / Khata No"),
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
      header: t("goldLoans.colMember", "Member"),
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{row.memberName}</p>
          <p className="text-xs text-neutral-500">{row.memberId}</p>
        </div>
      ),
    },
    {
      key: "ornamentSummary",
      header: t("goldLoans.colPledgedGold", "Pledged Gold"),
      render: (_, row) => (
        <div>
          <p className="font-medium text-neutral-800">{row.ornamentSummary}</p>
          <p className="text-xs text-neutral-500">
            Gross: {row.grossWeightGrams}g • Net: {row.netWeightGrams ?? row.grossWeightGrams}g • {row.purity}
          </p>
        </div>
      ),
    },
    {
      key: "outstandingPrincipal",
      header: t("goldLoans.colPrincipalBal", "Principal Bal."),
      render: (v, row) => (
        <div>
          <span className="font-extrabold text-neutral-900">{formatINR(Number(v))}</span>
          <p className="text-xs text-neutral-500">Sanctioned: {formatINR(row.sanctionedAmount)}</p>
        </div>
      ),
    },
    {
      key: "interestRatePA",
      header: t("goldLoans.colInterestPa", "Interest (P.A.)"),
      render: (_, row) => (
        <div>
          <p className="font-semibold">{row.interestRatePA}% P.A.</p>
          <p className="text-xs text-amber-700 font-semibold">Monthly: {formatINR(row.monthlyInterestDue)}</p>
        </div>
      ),
    },
    {
      key: "disbursedAt",
      header: t("goldLoans.colDisbursedYear", "Disbursed / MGF"),
      render: (v, row) => {
        const fy = getDisbursementFY(v ? String(v) : null, row.loanNo);
        return (
          <div>
            <p className="text-xs font-semibold text-neutral-800">
              {v ? formatDateIN(String(v).slice(0, 10)) : "—"}
            </p>
            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold">
              {fy}
            </span>
          </div>
        );
      },
    },
    { key: "nextDueDate", header: "Next Due", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: t("common.status", "Status"),
      render: (v, row) => (
        <div className="space-y-1">
          <Badge
            dot
            variant={
              v === "Active"
                ? "success"
                : v === "Overdue"
                ? "error"
                : v === "Pending Review"
                ? "warning"
                : "neutral"
            }
          >
            {String(v)}
          </Badge>
          {v === "Active" && row.disbursementStatus && (
            <div>
              {row.disbursementStatus === "disbursed" ? (
                <span className="text-[10px] font-bold text-emerald-700">Disbursed</span>
              ) : (
                <Link
                  href="/disbursements"
                  className="text-[10px] font-bold text-amber-700 hover:underline"
                >
                  Pending Disbursement →
                </Link>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "id",
      header: t("common.actions", "Action"),
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
          <Link
            href={`/gold-loans/${row.id}`}
            aria-label={`${t("goldLoans.viewEmi", "View / EMI")} for ${row.loanNo}`}
            title={t("goldLoans.viewEmi", "View / EMI")}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
          >
            <Eye className="h-4 w-4" />
          </Link>
          {isBackendSession && row.disbursementStatus === "disbursed" && row.status !== "Closed" && (
            <button
              type="button"
              title={row.assignedCashierName ? `Assigned: ${row.assignedCashierName}` : "Assign Cashier for EMI"}
              onClick={(e) => {
                e.stopPropagation();
                handleOpenAssignSingle(row);
              }}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                row.assignedCashierId
                  ? "bg-blue-50 text-primary-700 hover:bg-blue-100"
                  : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
              }`}
            >
              <UserCheck className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const activeLoansList = fyScopedLoans.filter((l) => l.status === "Active");
  const totalBookValue = activeLoansList.reduce((sum, l) => sum + l.outstandingPrincipal, 0);
  const overdueLoans = fyScopedLoans.filter((loan) => loan.isOverdue);
  const overdueInterestTotal = overdueLoans.reduce(
    (sum, loan) => sum + Math.max(0, loan.monthlyInterestDue),
    0
  );

  const kpis = [
    {
      label: t("goldLoans.goldLoanBook", "Gold Loan Book"),
      value: formatINR(totalBookValue),
      sub: t("goldLoans.goldLoanBookSub", "Total pledged portfolio"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Coins className="h-4 w-4" />,
    },
    {
      label: t("goldLoans.activeLoans", "Active Loans"),
      value: String(activeLoansList.length),
      sub: t("goldLoans.activeLoansSub", "Regular interest accounts"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: t("goldLoans.overdueInterest", "Overdue Interest"),
      value: formatINR(overdueInterestTotal),
      sub: t("goldLoans.overdueInterestSub", "Total interest due on overdue accounts"),
      cardClass: "bg-linear-to-br from-rose-50 via-white to-rose-50/70 border-rose-200/80",
      iconClass: "bg-rose-100 text-rose-700",
      icon: <AlertTriangle className="h-4 w-4" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Gold Loans..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs items={[{ label: t("common.dashboard", "Dashboard"), href: "/dashboard" }, { label: t("goldLoans.title", "Gold Loans") }]} />
            <h1 className="text-2xl font-extrabold text-white">{t("goldLoans.title", "Gold Loans")}</h1>
            <p className="text-sm text-blue-100">
              {t("goldLoans.subtitle", "Monthly mandatory interest • Principal min ₹500 • Interest on P.A. (UI preview)")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/gold-loans/npa">
              <Button
                className="bg-rose-600 text-white hover:bg-rose-700 font-bold shadow-sm border border-rose-400/40"
                icon={<ShieldAlert className="h-4 w-4" />}
              >
                {t("goldLoans.npaNotices", "NPA & Notices")}
              </Button>
            </Link>
            <Link href="/gold-loans/apply">
              <Button
                className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                icon={<Plus className="h-4 w-4" />}
              >
                {t("goldLoans.applyGoldLoan", "Apply Gold Loan")}
              </Button>
            </Link>
          </div>
        </div>

        {/* Live Gold Rate Strip (UI preview + manual override) */}
        <Card className="rounded-2xl bg-linear-to-r from-amber-50 via-orange-50/50 to-white border-amber-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700">
                <Coins className="h-4 w-4" />
                <span>{t("goldLoans.liveGoldRate", "Live Gold Rate API (UI Preview)")}</span>
                <span className="text-neutral-400 font-medium normal-case">• {rates.updatedAt}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-3 py-1 rounded-xl bg-white border border-amber-200 text-xs font-extrabold text-neutral-900">
                  22K: {formatINR(rates.rate22KPerGram)}/g
                </span>
                <span className="px-3 py-1 rounded-xl bg-white border border-amber-200 text-xs font-extrabold text-neutral-900">
                  20K: {formatINR(rates.rate20KPerGram)}/g
                </span>
                <span className="px-3 py-1 rounded-xl bg-white border border-amber-200 text-xs font-extrabold text-neutral-900">
                  18K: {formatINR(rates.rate18KPerGram)}/g
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={<Pencil className="h-3.5 w-3.5" />}
                onClick={openRateModal}
              >
                Edit Gold Rate
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => addToast({ type: "info", message: "Gold rate refresh preview (static UI)" })}
              >
                {t("goldLoans.refreshRate", "Refresh Rate")}
              </Button>
            </div>
          </div>
        </Card>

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

        {paymentRequests.length > 0 && (
          <EmiPaymentRequestsPanel
            requests={paymentRequests}
            isDirector={user?.role === "admin"}
            onReviewed={refreshGoldLoansAndRequests}
          />
        )}

        <TrendChartCard
          title={t("goldLoans.trendTitle", "Gold Loan Disbursement & Interest Trend (₹)")}
          subtitle={t("goldLoans.trendSubtitle", "Monitor loan book and monthly interest collections by week or month")}
          weeklyData={trendData.weekly}
          monthlyData={trendData.monthly}
          primaryLabel={t("goldLoans.loanBookLabel", "Loan Book (₹L)")}
          secondaryLabel={t("goldLoans.interestCollectedLabel", "Interest Collected (₹L)")}
          primaryColor="#E67E17"
          secondaryColor="#0B8A3E"
          valuePrefix="₹"
          valueSuffix=""
          icon={<Coins className="h-4 w-4" />}
          iconBgClass="bg-amber-50 text-amber-700"
        />

        <Card className="rounded-2xl space-y-3">
          <Input
            placeholder={t("goldLoans.searchPlaceholder", "Search by loan / khata no, member name, or TUC ID...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-bold text-neutral-500">Collection Filter:</span>
            {(["ALL", "UNASSIGNED", "ASSIGNED", "OVERDUE"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAssignmentFilter(f)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  assignmentFilter === f
                    ? "bg-amber-600 text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                {f === "ALL"
                  ? "All"
                  : f === "UNASSIGNED"
                    ? "Unassigned"
                    : f === "ASSIGNED"
                      ? "Assigned to Cashier"
                      : "Overdue Only"}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-bold text-neutral-500">
              MGF Series / Year:
            </span>
            <button
              type="button"
              onClick={() => setSelectedFY("ALL")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                selectedFY === "ALL"
                  ? "bg-primary-600 text-white"
                  : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
              }`}
            >
              All ({loans.length})
            </button>
            {availableFYs.map((fy) => (
              <button
                key={fy}
                type="button"
                onClick={() => setSelectedFY(fy)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  selectedFY === fy
                    ? "bg-primary-600 text-white"
                    : "bg-blue-50 text-blue-700 hover:bg-blue-100"
                }`}
              >
                {fy} ({fyCounts[fy] || 0})
              </button>
            ))}
          </div>
        </Card>

        {selectedLoans.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-200 bg-primary-50/80 px-4 py-3 shadow-xs">
            <div className="text-xs">
              <p className="font-extrabold text-primary-900">
                {selectedLoans.length} {selectedLoans.length === 1 ? "loan" : "loans"} selected
              </p>
              <p className="text-primary-700 mt-0.5">
                Est. Monthly Interest:{" "}
                <strong>
                  {formatINR(
                    selectedLoans.reduce((s, l) => s + (l.monthlyInterestDue || 0), 0)
                  )}
                </strong>{" "}
                • Principal:{" "}
                <strong>
                  {formatINR(
                    selectedLoans.reduce((s, l) => s + (l.outstandingPrincipal || 0), 0)
                  )}
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                icon={<Banknote className="h-3.5 w-3.5" />}
                onClick={() => {
                  setBulkPayDefaultMode("interest_only");
                  setBulkPayModalOpen(true);
                }}
              >
                Collect Interest ({selectedLoans.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                icon={<Coins className="h-3.5 w-3.5" />}
                onClick={() => {
                  setBulkPayDefaultMode("interest_plus_principal");
                  setBulkPayModalOpen(true);
                }}
              >
                Part Payment ({selectedLoans.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  setBulkPayDefaultMode("foreclose");
                  setBulkPayModalOpen(true);
                }}
              >
                Foreclose ({selectedLoans.length})
              </Button>
              {isBackendSession && (
                <Button
                  size="sm"
                  variant="outline"
                  className="border-blue-300 bg-white text-primary-800 hover:bg-blue-50"
                  icon={<UserCheck className="h-3.5 w-3.5" />}
                  onClick={() => void openAssignModalForLoans(selectedLoans)}
                >
                  Assign Cashier ({selectedLoans.length})
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedLoanIds([])}
              >
                Clear
              </Button>
            </div>
          </div>
        )}

        <Table data={filtered} columns={columns} onRowClick={(row) => router.push(`/gold-loans/${row.id}`)} />

        {/* Edit Today's Gold Rate Modal */}
        <Modal
          isOpen={isRateModalOpen}
          onClose={() => setIsRateModalOpen(false)}
          title="Set Society Gold Rate"
          subtitle="Update today's per-gram valuation rates for 24K, 22K, and 18K gold"
          icon={<Coins className="h-5 w-5" />}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsRateModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="edit-gold-rate-form">
                Save Rates
              </Button>
            </>
          }
        >
          <form id="edit-gold-rate-form" onSubmit={handleSaveRates} className="space-y-3.5">
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-4 space-y-3.5">
              <Input
                label="22K Gold Rate (₹ / gram)"
                type="number"
                min={1}
                value={rateDraft.rate22KPerGram}
                onChange={(e) => setRateDraft({ ...rateDraft, rate22KPerGram: e.target.value })}
                required
              />
              <Input
                label="20K Gold Rate (₹ / gram)"
                type="number"
                min={1}
                value={rateDraft.rate20KPerGram}
                onChange={(e) => setRateDraft({ ...rateDraft, rate20KPerGram: e.target.value })}
                required
              />
              <Input
                label="18K Gold Rate (₹ / gram)"
                type="number"
                min={1}
                value={rateDraft.rate18KPerGram}
                onChange={(e) => setRateDraft({ ...rateDraft, rate18KPerGram: e.target.value })}
                required
              />
            </div>

            <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-4 grid grid-cols-2 gap-3">
              <Input
                label="Base Monthly Rate (%)"
                type="number"
                step="0.1"
                min={0.1}
                value={rateDraft.baseMonthlyRate}
                onChange={(e) => setRateDraft({ ...rateDraft, baseMonthlyRate: e.target.value })}
              />
              <Input
                label="Overdue Monthly Rate (%)"
                type="number"
                step="0.1"
                min={0.1}
                value={rateDraft.overdueMonthlyRate}
                onChange={(e) => setRateDraft({ ...rateDraft, overdueMonthlyRate: e.target.value })}
              />
              <Input
                label="Overdue Threshold (Days)"
                type="number"
                min={1}
                value={rateDraft.overdueDaysThreshold}
                onChange={(e) => setRateDraft({ ...rateDraft, overdueDaysThreshold: e.target.value })}
              />
              <Input
                label="Overdue Tier 2 Monthly Rate (%)"
                type="number"
                step="0.1"
                min={0.1}
                max={30}
                value={rateDraft.secondOverdueMonthlyRate}
                onChange={(e) => setRateDraft({ ...rateDraft, secondOverdueMonthlyRate: e.target.value })}
                helperText="Must exceed Tier 1 rate; applies to all unpaid cycles after the threshold."
              />
              <Input
                label="Overdue Tier 2 Threshold (Days)"
                type="number"
                min={1}
                value={rateDraft.secondOverdueDaysThreshold}
                onChange={(e) => setRateDraft({ ...rateDraft, secondOverdueDaysThreshold: e.target.value })}
                helperText={`Must be greater than ${rateDraft.overdueDaysThreshold} days.`}
              />
              <Input
                label="Min Principal Payment (₹)"
                type="number"
                min={100}
                value={rateDraft.minPrincipalPayment}
                onChange={(e) => setRateDraft({ ...rateDraft, minPrincipalPayment: e.target.value })}
              />
              <Input
                label="Processing Fee (%)"
                type="number"
                step="0.1"
                min={0}
                max={10}
                value={rateDraft.processingFeePercent}
                onChange={(e) => setRateDraft({ ...rateDraft, processingFeePercent: e.target.value })}
              />
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={assignTargets.length > 0}
          onClose={() => setAssignTargets([])}
          title={
            assignTargets.length === 1
              ? `Assign Cashier — ${assignTargets[0].loanNo}`
              : `Assign Cashier — ${assignTargets.length} Loans`
          }
          subtitle={
            assignTargets.length === 1
              ? `${assignTargets[0].memberName} (${assignTargets[0].memberId})`
              : assignTargets.map((l) => l.loanNo).join(", ")
          }
          icon={<UserCheck className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setAssignTargets([])}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                disabled={isAssigning}
                onClick={async () => {
                  if (assignTargets.length === 0) return;
                  setIsAssigning(true);
                  try {
                    const cashierIdNum = assignCashierId ? Number(assignCashierId) : null;
                    const notePayload = assignNote.trim() || undefined;
                    const amountPayload =
                      cashierIdNum && assignCollectionAmount.trim()
                        ? Number(assignCollectionAmount)
                        : null;
                    const updatedMap = new Map<string, GoldLoanRecord>();
                    const failedLoans: string[] = [];

                    for (const target of assignTargets) {
                      try {
                        const updated = await tarkaApi.assignGoldLoanCashier(target.id, {
                          assigned_cashier_id: cashierIdNum,
                          assignment_note: notePayload,
                          assigned_collection_amount: amountPayload,
                        });
                        const mapped = mapBackendGoldLoan(updated);
                        updatedMap.set(mapped.id, mapped);
                      } catch {
                        failedLoans.push(target.loanNo);
                      }
                    }

                    if (updatedMap.size > 0) {
                      setLoans((prev) => prev.map((l) => updatedMap.get(l.id) || l));
                    }

                    if (failedLoans.length === 0) {
                      const firstUpdated = Array.from(updatedMap.values())[0];
                      const cashierName = firstUpdated?.assignedCashierName;
                      addToast({
                        type: "success",
                        message:
                          assignTargets.length === 1
                            ? cashierName
                              ? `Assigned ${firstUpdated.loanNo} to ${cashierName}`
                              : `Cleared cashier assignment for ${firstUpdated?.loanNo}`
                            : cashierName
                              ? `Assigned ${updatedMap.size} loans to ${cashierName}`
                              : `Cleared cashier assignment for ${updatedMap.size} loans`,
                      });
                      if (assignTargets.length > 1) {
                        setSelectedLoanIds([]);
                      }
                      setAssignTargets([]);
                    } else {
                      addToast({
                        type: "error",
                        message: `${updatedMap.size} assigned, ${failedLoans.length} failed (${failedLoans[0]})`,
                      });
                    }
                  } catch (err) {
                    addToast({
                      type: "error",
                      message: err instanceof Error ? err.message : "Failed to assign cashier",
                    });
                  } finally {
                    setIsAssigning(false);
                  }
                }}
              >
                {isAssigning
                  ? "Saving..."
                  : assignTargets.length > 1
                    ? `Assign ${assignTargets.length} Loans`
                    : "Save Assignment"}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-neutral-700">
                Select Cashier / Staff for EMI Collection
              </label>
              <select
                value={assignCashierId}
                onChange={(e) => setAssignCashierId(e.target.value)}
                className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-neutral-900"
              >
                <option value="">— Unassigned —</option>
                {cashiers.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.name} ({emp.designation})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Cash Collection Amount (₹, Optional)"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 5000 (interest or interest + part principal)"
              value={assignCollectionAmount}
              onChange={(e) => setAssignCollectionAmount(e.target.value)}
              helperText="If entered, the cashier will only need to enter cash denominations to collect this amount."
            />
            <Input
              label="Collection Note (Optional)"
              placeholder="e.g. Follow up for 2 months overdue interest"
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
            />
          </div>
        </Modal>

        <BulkGoldLoanPayModal
          isOpen={bulkPayModalOpen}
          onClose={() => setBulkPayModalOpen(false)}
          loans={selectedLoans}
          defaultMode={bulkPayDefaultMode}
          onCompleted={async () => {
            setSelectedLoanIds([]);
            await refreshGoldLoansAndRequests();
          }}
        />
      </div>
    </DashboardLayout>
  );
}
