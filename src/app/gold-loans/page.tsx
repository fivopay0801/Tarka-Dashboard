"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Coins, Eye, PackagePlus, Pencil, Plus, RefreshCw, Search } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  Table,
  TrendChartCard,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { LIVE_GOLD_RATE_MOCK, MOCK_GOLD_LOANS, TREND_GOLD_LOANS } from "@/lib/mockData";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { GoldLoanRecord } from "@/types";

const GOLD_RATE_STORAGE_KEY = "tarka_live_gold_rates";

export default function GoldLoansPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [rates, setRates] = useState(LIVE_GOLD_RATE_MOCK);
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [rateDraft, setRateDraft] = useState({
    rate24KPerGram: String(LIVE_GOLD_RATE_MOCK.rate24KPerGram),
    rate22KPerGram: String(LIVE_GOLD_RATE_MOCK.rate22KPerGram),
    rate18KPerGram: String(LIVE_GOLD_RATE_MOCK.rate18KPerGram),
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(GOLD_RATE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.rate24KPerGram && parsed?.rate22KPerGram && parsed?.rate18KPerGram) {
          setRates(parsed);
        }
      }
    } catch {
      // fallback to default rates
    }
  }, []);

  const openRateModal = () => {
    setRateDraft({
      rate24KPerGram: String(rates.rate24KPerGram),
      rate22KPerGram: String(rates.rate22KPerGram),
      rate18KPerGram: String(rates.rate18KPerGram),
    });
    setIsRateModalOpen(true);
  };

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const r24 = Number(rateDraft.rate24KPerGram);
    const r22 = Number(rateDraft.rate22KPerGram);
    const r18 = Number(rateDraft.rate18KPerGram);
    if (r24 <= 0 || r22 <= 0 || r18 <= 0) {
      addToast({ type: "error", message: "Please enter valid gold rates greater than 0" });
      return;
    }
    const next = {
      rate24KPerGram: r24,
      rate22KPerGram: r22,
      rate18KPerGram: r18,
      updatedAt: `Updated ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`,
      source: "Manual Society Rate Override",
    };
    setRates(next);
    localStorage.setItem(GOLD_RATE_STORAGE_KEY, JSON.stringify(next));
    setIsRateModalOpen(false);
    addToast({ type: "success", message: "Today's gold rates updated" });
  };

  const filtered = MOCK_GOLD_LOANS.filter(
    (loan) =>
      loan.loanNo.toLowerCase().includes(search.toLowerCase()) ||
      loan.memberName.toLowerCase().includes(search.toLowerCase()) ||
      loan.memberId.toLowerCase().includes(search.toLowerCase())
  );

  const columns: TableColumn<GoldLoanRecord>[] = [
    {
      key: "loanNo",
      header: "Loan No",
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "memberName",
      header: "Member",
      render: (_, row) => (
        <div>
          <p className="font-bold text-neutral-900">{row.memberName}</p>
          <p className="text-xs text-neutral-500">{row.memberId}</p>
        </div>
      ),
    },
    {
      key: "ornamentSummary",
      header: "Pledged Gold",
      render: (_, row) => (
        <div>
          <p className="font-medium text-neutral-800">{row.ornamentSummary}</p>
          <p className="text-xs text-neutral-500">
            {row.grossWeightGrams}g • {row.purity}
          </p>
        </div>
      ),
    },
    {
      key: "outstandingPrincipal",
      header: "Principal Bal.",
      render: (v) => <span className="font-extrabold text-neutral-900">{formatINR(Number(v))}</span>,
    },
    {
      key: "interestRatePA",
      header: "Interest (P.A.)",
      render: (_, row) => (
        <div>
          <p className="font-semibold">{row.interestRatePA}% P.A.</p>
          <p className="text-xs text-amber-700 font-semibold">Monthly: {formatINR(row.monthlyInterestDue)}</p>
        </div>
      ),
    },
    { key: "nextDueDate", header: "Next Due", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => (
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
      ),
    },
    {
      key: "id",
      header: "Action",
      render: (_, row) => (
        <Link
          href={`/gold-loans/${row.id}`}
          aria-label={`${t("goldLoans.viewEmi", "View / EMI")} for ${row.loanNo}`}
          title={t("goldLoans.viewEmi", "View / EMI")}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
        >
          <Eye className="h-4 w-4" />
        </Link>
      ),
    },
  ];

  const kpis = [
    {
      label: t("goldLoans.goldLoanBook", "Gold Loan Book"),
      value: "₹9.64 Cr",
      sub: t("goldLoans.goldLoanBookSub", "Total pledged portfolio"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Coins className="h-4 w-4" />,
    },
    {
      label: t("goldLoans.activeLoans", "Active Loans"),
      value: String(MOCK_GOLD_LOANS.filter((l) => l.status === "Active").length),
      sub: t("goldLoans.activeLoansSub", "Regular interest accounts"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: t("goldLoans.overdueInterest", "Overdue Interest"),
      value: String(MOCK_GOLD_LOANS.filter((l) => l.status === "Overdue").length),
      sub: t("goldLoans.overdueInterestSub", "Requires monthly follow-up"),
      cardClass: "bg-linear-to-br from-rose-50 via-white to-rose-50/70 border-rose-200/80",
      iconClass: "bg-rose-100 text-rose-700",
      icon: <AlertTriangle className="h-4 w-4" />,
    },
  ];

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
            <Link href="/gold-loans/products">
              <Button
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<PackagePlus className="h-4 w-4" />}
              >
                Gold Loan Products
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
                  24K: {formatINR(rates.rate24KPerGram)}/g
                </span>
                <span className="px-3 py-1 rounded-xl bg-white border border-amber-200 text-xs font-extrabold text-neutral-900">
                  22K: {formatINR(rates.rate22KPerGram)}/g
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

        <TrendChartCard
          title="Gold Loan Disbursement & Interest Trend (₹ in Lakhs)"
          subtitle="Monitor loan book and monthly interest collections by week or month"
          weeklyData={TREND_GOLD_LOANS.weekly}
          monthlyData={TREND_GOLD_LOANS.monthly}
          primaryLabel="Loan Book (₹L)"
          secondaryLabel="Interest Collected (₹L)"
          primaryColor="#E67E17"
          secondaryColor="#0B8A3E"
          valuePrefix="₹"
          valueSuffix="L"
          icon={<Coins className="h-4 w-4" />}
          iconBgClass="bg-amber-50 text-amber-700"
        />

        <Card className="rounded-2xl">
          <Input
            placeholder={t("goldLoans.searchPlaceholder", "Search by loan number, member name, or TUC ID...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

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
                label="24K Gold Rate (₹ / gram)"
                type="number"
                min={1}
                value={rateDraft.rate24KPerGram}
                onChange={(e) => setRateDraft({ ...rateDraft, rate24KPerGram: e.target.value })}
                required
              />
              <Input
                label="22K Gold Rate (₹ / gram)"
                type="number"
                min={1}
                value={rateDraft.rate22KPerGram}
                onChange={(e) => setRateDraft({ ...rateDraft, rate22KPerGram: e.target.value })}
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
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
