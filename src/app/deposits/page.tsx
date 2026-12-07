"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, Eye, Landmark, PackagePlus, Plus, Search, Users } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  FdCertificateModal,
  Input,
  Table,
  TrendChartCard,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { MOCK_FDS, SOCIETY_STATS, TREND_DEPOSITS } from "@/lib/mockData";
import { exportFdCertificatePdf } from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { FixedDepositRecord } from "@/types";

export default function DepositsPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [search, setSearch] = useState("");
  const [previewFd, setPreviewFd] = useState<FixedDepositRecord | null>(null);

  const filtered = MOCK_FDS.filter(
    (fd) =>
      fd.memberName.toLowerCase().includes(search.toLowerCase()) ||
      fd.fdNumber.toLowerCase().includes(search.toLowerCase()) ||
      fd.memberId.toLowerCase().includes(search.toLowerCase())
  );

  const columns: TableColumn<FixedDepositRecord>[] = [
    {
      key: "fdNumber",
      header: "FD Number",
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
        <Badge dot variant={v === "Active" ? "success" : v === "Matured" ? "info" : "neutral"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "Certificate",
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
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
        </div>
      ),
    },
  ];

  const kpis = [
    {
      label: t("deposits.totalFdCorpus", "Total FD Corpus"),
      value: "₹14.85 Cr",
      sub: t("deposits.totalFdSub", "Society fixed deposits"),
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconClass: "bg-violet-100 text-violet-700",
      icon: <Landmark className="h-4 w-4" />,
    },
    {
      label: t("deposits.activeFdAccounts", "Active FD Accounts"),
      value: String(MOCK_FDS.filter((f) => f.status === "Active").length),
      sub: t("deposits.activeFdSub", "Ongoing term deposits"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: t("deposits.totalMembersBase", "Total Members Base"),
      value: SOCIETY_STATS.totalMembers.toLocaleString("en-IN"),
      sub: t("deposits.totalMembersSub", "Eligible society members"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Users className="h-4 w-4" />,
    },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs items={[{ label: t("common.dashboard", "Dashboard"), href: "/dashboard" }, { label: t("deposits.title", "Fixed Deposits (FD)") }]} />
            <h1 className="text-2xl font-extrabold text-white">{t("deposits.title", "Fixed Deposits (FD)")}</h1>
            <p className="text-sm text-blue-100">{t("deposits.subtitle", "Monitor society fixed deposit accounts and maturity schedules.")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/deposits/products">
              <Button
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<PackagePlus className="h-4 w-4" />}
              >
                FD Products
              </Button>
            </Link>
            <Link href="/deposits/add">
              <Button
                className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                icon={<Plus className="h-4 w-4" />}
              >
                {t("deposits.bookNewFd", "Book New FD")}
              </Button>
            </Link>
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
          title="Fixed Deposit Trend (₹ in Lakhs)"
          subtitle="Monitor FD corpus growth and active accounts by week or month"
          weeklyData={TREND_DEPOSITS.weekly}
          monthlyData={TREND_DEPOSITS.monthly}
          primaryLabel="FD Corpus (₹L)"
          secondaryLabel="Active Accounts"
          primaryColor="#7C3AED"
          secondaryColor="#0B8A3E"
          icon={<Landmark className="h-4 w-4" />}
          iconBgClass="bg-violet-50 text-violet-700"
        />

        <Card className="rounded-2xl">
          <Input
            placeholder={t("deposits.searchPlaceholder", "Search by FD number, member name, or TUC ID...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        <Table data={filtered} columns={columns} />

        <FdCertificateModal certificate={previewFd} onClose={() => setPreviewFd(null)} />
      </div>
    </DashboardLayout>
  );
}
