"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  Coins,
  FileBarChart2,
  Landmark,
  PieChart as PieChartIcon,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { ChristmasDashboardBanner } from "@/components/festival/ChristmasTheme";
import { Badge, Card, PageLoader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { formatINR } from "@/lib/utils";
import {
  mapBackendGoldLoan,
  mapMemberToCustomer,
  tarkaApi,
  type BackendAnalyticsOverview,
  type BackendPortfolioPoint,
} from "@/services/tarkaApi";
import type { CustomerRecord, GoldLoanRecord } from "@/types";

interface SparklineKpi {
  title: string;
  value: string;
  trend: string;
  trendDirection: "up" | "down" | "flat" | "unavailable";
  cardClass: string;
  iconBgClass: string;
  strokeColor: string;
  fillColor: string;
  sparkPath: string;
  icon: React.ReactNode;
}

const buildSparkPath = (current: number, previous: number) => {
  const change = previous === 0 ? (current === 0 ? 0 : 0.2) : (current - previous) / Math.abs(previous);
  const boundedChange = Math.max(-0.2, Math.min(0.2, change));
  const endY = 14 - (boundedChange / 0.2) * 9;
  return `M2 14 C20 14, 50 ${endY.toFixed(1)}, 70 ${endY.toFixed(1)}`;
};

const getMonthOverMonthTrend = (current: number, previous?: number) => {
  if (previous === undefined || !Number.isFinite(previous)) {
    return {
      label: "—",
      direction: "unavailable" as const,
      sparkPath: buildSparkPath(current, current),
    };
  }

  if (previous === 0) {
    return {
      label: current === 0 ? "0.0%" : "New",
      direction: current > 0 ? "up" as const : "flat" as const,
      sparkPath: buildSparkPath(current, previous),
    };
  }

  const change = ((current - previous) / Math.abs(previous)) * 100;
  return {
    label: `${change > 0 ? "+" : ""}${change.toFixed(1)}%`,
    direction: change > 0 ? "up" as const : change < 0 ? "down" as const : "flat" as const,
    sparkPath: buildSparkPath(current, previous),
  };
};

export default function DashboardPage() {
  const { isBackendSession, user } = useAuth();
  const { t, language } = useLanguage();
  const [timeframe, setTimeframe] = useState<"weekly" | "6m" | "3m">("6m");
  const [liveCustomers, setLiveCustomers] = useState<CustomerRecord[]>([]);
  const [liveGoldLoans, setLiveGoldLoans] = useState<GoldLoanRecord[]>([]);
  const [overview, setOverview] = useState<BackendAnalyticsOverview | null>(null);
  const [liveChart, setLiveChart] = useState<BackendPortfolioPoint[] | null>(null);
  const [pendingEmiRequestsCount, setPendingEmiRequestsCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isBackendSession) {
      setLiveCustomers([]);
      setLiveGoldLoans([]);
      setOverview(null);
      setLiveChart(null);
      setPendingEmiRequestsCount(0);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    Promise.allSettled([
      tarkaApi.getAnalyticsOverview(timeframe),
      tarkaApi.getMembers(),
      tarkaApi.getGoldLoans(),
      user?.role === "admin"
        ? tarkaApi.getGoldLoanPaymentRequests({ status: "pending" })
        : Promise.resolve([]),
    ])
      .then(([overviewRes, membersRes, loansRes, reqsRes]) => {
        if (cancelled) return;
        if (overviewRes.status === "fulfilled") {
          setOverview(overviewRes.value);
          setLiveChart(overviewRes.value.portfolioChart);
        }
        if (membersRes.status === "fulfilled") {
          setLiveCustomers(membersRes.value.map(mapMemberToCustomer));
        }
        if (loansRes.status === "fulfilled") {
          setLiveGoldLoans(loansRes.value.map(mapBackendGoldLoan));
        }
        if (reqsRes.status === "fulfilled" && Array.isArray(reqsRes.value)) {
          setPendingEmiRequestsCount(reqsRes.value.length);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isBackendSession, timeframe, user?.role]);

  const pendingKycList = liveCustomers.filter((c) => c.kycStatus === "Pending");
  const pendingKycCount = overview?.stats.pendingKyc ?? pendingKycList.length;

  const activeGoldLoans =
    overview?.stats.activeGoldLoans ?? liveGoldLoans.filter((g) => g.status === "Active").length;
  const overdueGoldLoans =
    overview?.stats.overdueGoldLoans ?? liveGoldLoans.filter((g) => g.status === "Overdue").length;
  const reviewGoldLoans =
    overview?.stats.pendingReviewGoldLoans ??
    liveGoldLoans.filter((g) => g.status === "Pending Review").length;

  const chartData = liveChart || [];

  const localeCode = language === "mr" ? "mr-IN" : language === "hi" ? "hi-IN" : "en-IN";
  const todayDisplay = new Date().toLocaleDateString(localeCode, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const fdTotal = overview?.stats.fdCorpus ?? 0;
  const goldTotal = overview?.stats.goldLoanBook ?? 0;
  const shareTotal = overview?.stats.shareCapital ?? 0;
  const combinedTotal = fdTotal + goldTotal + shareTotal;
  const pct = (part: number) =>
    combinedTotal > 0 ? `${((part / combinedTotal) * 100).toFixed(1)}%` : "0%";

  const portfolioDonut = [
    { name: t("dashboard.fixedDeposits", "Fixed Deposits"), value: fdTotal || 1, share: pct(fdTotal), color: "#1D5BF2", amount: formatINR(fdTotal) },
    { name: t("dashboard.goldLoanBook", "Gold Loan Book"), value: goldTotal || 1, share: pct(goldTotal), color: "#F59E0B", amount: formatINR(goldTotal) },
    { name: t("dashboard.shareCapital", "Share Capital"), value: shareTotal || 1, share: pct(shareTotal), color: "#0B8A3E", amount: formatINR(shareTotal) },
  ];

  const totalMembersCount = overview?.stats.totalMembers ?? liveCustomers.length;
  const activeMembersCount =
    overview?.stats.activeMembers ?? liveCustomers.filter((c) => c.accountStatus === "Active").length;
  const totalMembersDisplay = totalMembersCount.toLocaleString("en-IN");
  const activeMembersDisplay = activeMembersCount.toLocaleString("en-IN");

  const liveTotals = overview ? overview.stats : null;
  const previousMonthStats = overview?.previousMonthStats;
  const totalMembersTrend = getMonthOverMonthTrend(
    totalMembersCount,
    previousMonthStats?.totalMembers
  );
  const activeMembersTrend = getMonthOverMonthTrend(
    activeMembersCount,
    previousMonthStats?.activeMembers
  );
  const fdCorpusTrend = getMonthOverMonthTrend(fdTotal, previousMonthStats?.fdCorpus);
  const goldLoanBookTrend = getMonthOverMonthTrend(goldTotal, previousMonthStats?.goldLoanBook);
  const shareCapitalTrend = getMonthOverMonthTrend(shareTotal, previousMonthStats?.shareCapital);

  const kpiCards: SparklineKpi[] = [
    {
      title: t("dashboard.totalMembers", "Total Members"),
      value: totalMembersDisplay,
      trend: totalMembersTrend.label,
      trendDirection: totalMembersTrend.direction,
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconBgClass: "bg-blue-100 text-blue-700",
      strokeColor: "#1D5BF2",
      fillColor: "#DBEAFE",
      sparkPath: totalMembersTrend.sparkPath,
      icon: <Users className="h-4 w-4" />,
    },
    {
      title: t("dashboard.activeMembers", "Active Members"),
      value: activeMembersDisplay,
      trend: activeMembersTrend.label,
      trendDirection: activeMembersTrend.direction,
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconBgClass: "bg-emerald-100 text-emerald-700",
      strokeColor: "#0B8A3E",
      fillColor: "#D1FAE5",
      sparkPath: activeMembersTrend.sparkPath,
      icon: <UserCheck className="h-4 w-4" />,
    },
    {
      title: t("dashboard.fdCorpus", "FD Corpus"),
      value: formatINR(liveTotals?.fdCorpus ?? 0),
      trend: fdCorpusTrend.label,
      trendDirection: fdCorpusTrend.direction,
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconBgClass: "bg-violet-100 text-violet-700",
      strokeColor: "#7C3AED",
      fillColor: "#EDE9FE",
      sparkPath: fdCorpusTrend.sparkPath,
      icon: <Landmark className="h-4 w-4" />,
    },
    {
      title: t("dashboard.goldLoanBook", "Gold Loan Book"),
      value: formatINR(liveTotals?.goldLoanBook ?? 0),
      trend: goldLoanBookTrend.label,
      trendDirection: goldLoanBookTrend.direction,
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconBgClass: "bg-amber-100 text-amber-700",
      strokeColor: "#E67E17",
      fillColor: "#FEF3C7",
      sparkPath: goldLoanBookTrend.sparkPath,
      icon: <Coins className="h-4 w-4" />,
    },
    {
      title: t("dashboard.shareCapital", "Share Capital"),
      value: formatINR(liveTotals?.shareCapital ?? 0),
      trend: shareCapitalTrend.label,
      trendDirection: shareCapitalTrend.direction,
      cardClass: "bg-linear-to-br from-cyan-50 via-white to-teal-50/70 border-cyan-200/80",
      iconBgClass: "bg-cyan-100 text-cyan-700",
      strokeColor: "#0891B2",
      fillColor: "#CFFAFE",
      sparkPath: shareCapitalTrend.sparkPath,
      icon: <PieChartIcon className="h-4 w-4" />,
    },
  ];

  const bottomTiles = [
    {
      title: t("dashboard.memberManagement", "Member Management"),
      subtitle: t("dashboard.memberManagementSub", "Manage members & KYC"),
      href: "/customers",
      bgClass: "bg-linear-to-br from-blue-50 to-indigo-50/60 border-blue-200/80 hover:border-blue-400",
      iconClass: "bg-blue-100 text-blue-700",
      arrowClass: "text-blue-700",
      icon: <Users className="h-5 w-5" />,
    },
    {
      title: t("dashboard.loanOperations", "Loan Operations"),
      subtitle: t("dashboard.loanOperationsSub", "Track gold loans & EMIs"),
      href: "/gold-loans",
      bgClass: "bg-linear-to-br from-emerald-50 to-teal-50/60 border-emerald-200/80 hover:border-emerald-400",
      iconClass: "bg-emerald-100 text-emerald-700",
      arrowClass: "text-emerald-700",
      icon: <Coins className="h-5 w-5" />,
    },
    {
      title: t("dashboard.reportsAnalytics", "Reports & Analytics"),
      subtitle: t("dashboard.reportsAnalyticsSub", "View & export PDF/Excel/CSV"),
      href: "/reports",
      bgClass: "bg-linear-to-br from-violet-50 to-purple-50/60 border-violet-200/80 hover:border-violet-400",
      iconClass: "bg-violet-100 text-violet-700",
      arrowClass: "text-violet-700",
      icon: <FileBarChart2 className="h-5 w-5" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Dashboard..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Executive Hero Banner */}
        <ChristmasDashboardBanner />
        <div className="relative overflow-hidden rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 sm:p-7 text-white shadow-stripe">
          <div className="absolute right-0 top-0 bottom-0 w-72 opacity-15 pointer-events-none">
            <svg viewBox="0 0 300 140" className="w-full h-full" fill="none">
              <rect x="130" y="35" width="38" height="105" stroke="white" strokeWidth="1.5" />
              <rect x="176" y="18" width="44" height="122" stroke="white" strokeWidth="1.5" />
              <rect x="228" y="48" width="36" height="92" stroke="white" strokeWidth="1.5" />
              <circle cx="85" cy="40" r="28" stroke="white" strokeWidth="1" strokeDasharray="4 4" />
            </svg>
          </div>

          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {t("dashboard.title", "Society Overview")}
              </h1>
              <p className="text-sm text-blue-100">
                {t(
                  "dashboard.subtitle",
                  "Track your society's portfolio, KYC, shares, FDs and gold loans"
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2 text-xs font-semibold backdrop-blur-xs">
                <Calendar className="h-4 w-4 text-blue-100" />
                <span>{todayDisplay}</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/25 border border-emerald-300/35 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xs">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
                <span>{t("brand.slogan", "Trust is Power !")}</span>
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              </div>
            </div>
          </div>
        </div>

        {user?.role === "admin" && pendingEmiRequestsCount > 0 && (
          <Link
            href="/gold-loans"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-amber-950 shadow-xs hover:bg-amber-100/70 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-200 text-amber-800 font-extrabold text-sm">
                {pendingEmiRequestsCount}
              </span>
              <div>
                <p className="text-sm font-extrabold">
                  Pending EMI Edit / Delete Request{pendingEmiRequestsCount === 1 ? "" : "s"}
                </p>
                <p className="text-xs text-amber-800">
                  Cashier has requested correction(s) on collected EMI entries. Click to review and approve.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white">
              Review in Gold Loans <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}

        {/* 5 Pastel KPI Cards with Mini Sparklines */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {kpiCards.map((card) => (
            <div
              key={card.title}
              className={`rounded-2xl border p-4 shadow-xs hover:shadow-stripe transition-shadow flex flex-col justify-between ${card.cardClass}`}
            >
              <div className="flex items-center gap-2.5 mb-3">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconBgClass}`}>
                  {card.icon}
                </div>
                <p className="text-xs font-bold text-neutral-700 leading-tight">{card.title}</p>
              </div>

              <div className="flex items-end justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <p className="text-xl xl:text-[22px] font-extrabold text-neutral-900 tracking-tight leading-none truncate">
                    {card.value}
                  </p>
                  <p
                    className={`mt-2 inline-flex items-center gap-1 text-[11px] font-bold ${
                      card.trendDirection === "up"
                        ? "text-success-600"
                        : card.trendDirection === "down"
                        ? "text-error-600"
                        : "text-neutral-500"
                    }`}
                  >
                    {card.trendDirection === "up" && <TrendingUp className="h-3 w-3 shrink-0" />}
                    {card.trendDirection === "down" && <TrendingDown className="h-3 w-3 shrink-0" />}
                    <span>{card.trend}</span>
                    <span className="font-medium text-neutral-500">
                      {t("dashboard.vsLastMonth", "vs last month")}
                    </span>
                  </p>
                </div>

                <svg viewBox="0 0 72 28" className="w-12 h-6 shrink-0" fill="none" aria-hidden="true">
                  <path d={`${card.sparkPath} L70 28 L2 28 Z`} fill={card.fillColor} opacity="0.7" />
                  <path d={card.sparkPath} stroke={card.strokeColor} strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </div>
            </div>
          ))}
        </div>

        {/* Middle Row: Portfolio Growth Bar Chart + Portfolio Mix Donut */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 space-y-4 rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-neutral-900">
                    {t("dashboard.portfolioGrowth", "Portfolio Growth (₹)")}
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {t(
                      "dashboard.portfolioGrowthSub",
                      "Monthly growth across Fixed Deposits, Gold Loans & Share Capital"
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 text-xs font-semibold text-neutral-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1D5BF2]" />{" "}
                    {t("dashboard.fdShort", "FD")}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />{" "}
                    {t("dashboard.goldLoansShort", "Gold Loans")}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-success-600" />{" "}
                    {t("dashboard.sharesShort", "Shares")}
                  </span>
                </div>

                <select
                  aria-label="Chart timeframe"
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as "weekly" | "6m" | "3m")}
                  className="rounded-xl border border-border-light bg-neutral-50 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 focus:outline-none cursor-pointer"
                >
                  <option value="weekly">{t("common.weekly", "Weekly")}</option>
                  <option value="6m">{t("dashboard.sixMonths", "6 Months")}</option>
                  <option value="3m">{t("dashboard.threeMonths", "3 Months")}</option>
                </select>
              </div>
            </div>

            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData.map((d) => ({
                    ...d,
                    fdVal: d.fdAmount ?? Math.round((d.fdLakhs || 0) * 100000),
                    goldVal: d.goldLoanAmount ?? Math.round((d.goldLoanLakhs || 0) * 100000),
                    sharesVal: d.sharesAmount ?? Math.round((d.sharesLakhs || 0) * 100000),
                  }))}
                  margin={{ top: 20, right: 8, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                  <YAxis
                    width={95}
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`}
                  />
                  <Tooltip
                    formatter={(value: unknown) => formatINR(Number(value) || 0)}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      boxShadow: "0 10px 25px -5px rgba(15,23,42,0.12)",
                    }}
                  />
                  <Bar dataKey="fdVal" name={t("dashboard.fdShort", "FD")} fill="#1D5BF2" radius={[6, 6, 0, 0]}>
                    <LabelList
                      dataKey="fdVal"
                      position="top"
                      formatter={(v: unknown) => (Number(v) > 0 ? formatINR(Number(v)) : "0")}
                      style={{ fontSize: 9, fontWeight: 700, fill: "#1E293B" }}
                    />
                  </Bar>
                  <Bar dataKey="goldVal" name={t("dashboard.goldLoansShort", "Gold Loans")} fill="#F59E0B" radius={[6, 6, 0, 0]}>
                    <LabelList
                      dataKey="goldVal"
                      position="top"
                      formatter={(v: unknown) => (Number(v) > 0 ? formatINR(Number(v)) : "0")}
                      style={{ fontSize: 9, fontWeight: 700, fill: "#1E293B" }}
                    />
                  </Bar>
                  <Bar dataKey="sharesVal" name={t("dashboard.sharesShort", "Shares")} fill="#0B8A3E" radius={[6, 6, 0, 0]}>
                    <LabelList
                      dataKey="sharesVal"
                      position="top"
                      formatter={(v: unknown) => (Number(v) > 0 ? formatINR(Number(v)) : "0")}
                      style={{ fontSize: 9, fontWeight: 700, fill: "#1E293B" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Portfolio Mix Donut Chart */}
          <Card className="space-y-4 rounded-2xl flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <PieChartIcon className="h-4 w-4" />
                </div>
                <h2 className="text-base font-bold text-neutral-900">
                  {t("dashboard.portfolioMix", "Portfolio Mix")}
                </h2>
              </div>
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 rounded-xl border border-border-light px-2.5 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                <span>{t("dashboard.viewDetails", "View Details")}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative w-36 h-36 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={portfolioDonut}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={62}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {portfolioDonut.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-5">
                  <span className="text-[11px] font-extrabold text-neutral-900 leading-tight">
                    {formatINR(combinedTotal)}
                  </span>
                  <span className="text-[10px] font-semibold text-neutral-500">
                    {t("dashboard.total", "Total")}
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5 min-w-0">
                {portfolioDonut.map((item) => (
                  <div key={item.name} className="flex items-start justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-700 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-neutral-900">{item.amount}</p>
                      <p className="text-[10px] text-neutral-400">({item.share})</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-border-light flex flex-wrap items-center gap-2">
              <Badge dot variant="success">
                {activeGoldLoans} {t("dashboard.activeGold", "Active Gold")}
              </Badge>
              <Badge dot variant="warning">
                {reviewGoldLoans} {t("dashboard.review", "Review")}
              </Badge>
              <Badge dot variant="error">
                {overdueGoldLoans} {t("dashboard.overdue", "Overdue")}
              </Badge>
            </div>
          </Card>
        </div>

        {/* Bottom Row: 3 Action Tiles + Pending KYC Queue */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {bottomTiles.map((tile) => (
              <Link
                key={tile.href}
                href={tile.href}
                className={`rounded-2xl border p-5 transition-all shadow-xs hover:shadow-stripe flex flex-col justify-between gap-4 ${tile.bgClass}`}
              >
                <div className="flex items-center justify-between">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${tile.iconClass}`}>
                    {tile.icon}
                  </div>
                  <span className={`w-8 h-8 rounded-full bg-white/80 flex items-center justify-center shadow-2xs ${tile.arrowClass}`}>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-neutral-900">{tile.title}</h3>
                  <p className="text-xs text-neutral-600 mt-0.5">{tile.subtitle}</p>
                </div>
              </Link>
            ))}
          </div>

          <Card className="rounded-2xl flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-neutral-900">
                  {t("dashboard.pendingKycQueue", "Pending KYC Queue")}
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {t("dashboard.pendingKycSub", "Members awaiting KYC verification")}
                </p>
              </div>
              <Badge variant="warning">
                {pendingKycCount} {t("dashboard.pendingBadge", "Pending")}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center -space-x-2">
                {pendingKycList.slice(0, 4).map((cust, i) => {
                  const initials = cust.fullName
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  const colors = [
                    "bg-blue-600 text-white",
                    "bg-saffron-500 text-white",
                    "bg-emerald-600 text-white",
                  ];
                  return (
                    <div
                      key={cust.id}
                      title={cust.fullName}
                      className={`w-9 h-9 rounded-full border-2 border-white text-xs font-extrabold flex items-center justify-center shadow-2xs ${
                        colors[i % colors.length]
                      }`}
                    >
                      {initials}
                    </div>
                  );
                })}
                <div className="w-9 h-9 rounded-full border-2 border-white bg-neutral-100 text-neutral-700 text-xs font-bold flex items-center justify-center">
                  +{Math.max(0, pendingKycCount - Math.min(4, pendingKycList.length))}
                </div>
              </div>

              <Link
                href="/customers"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5BF2] px-4 py-2 text-xs font-bold text-white hover:bg-primary-700 transition-colors shadow-xs shrink-0"
              >
                <span>{t("dashboard.viewQueue", "View Queue")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
