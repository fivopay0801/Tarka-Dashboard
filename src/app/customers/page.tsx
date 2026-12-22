"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Eye, Search, UserCheck, UserPlus, Users } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, Input, PageLoader, Select, Table, TrendChartCard, useToast, type TableColumn } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapMemberToCustomer, tarkaApi, type BackendTrendPoint } from "@/services/tarkaApi";
import { formatDateIN } from "@/lib/utils";
import type { CustomerRecord } from "@/types";

export default function CustomersPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [trendData, setTrendData] = useState<{ weekly: BackendTrendPoint[]; monthly: BackendTrendPoint[] }>({
    weekly: [],
    monthly: [],
  });
  const [search, setSearch] = useState("");
  const [kycFilter, setKycFilter] = useState("ALL");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isBackendSession) {
      setCustomers([]);
      setTrendData({ weekly: [], monthly: [] });
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      tarkaApi.getMembers(),
      tarkaApi.getAnalyticsTrends("customers").catch(() => null),
    ])
      .then(([rows, trends]) => {
        if (cancelled) return;
        setCustomers(rows.map(mapMemberToCustomer));
        if (trends) setTrendData({ weekly: trends.weekly, monthly: trends.monthly });
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load members from backend",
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

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      const matchesSearch =
        c.fullName.toLowerCase().includes(search.toLowerCase()) ||
        c.memberId.toLowerCase().includes(search.toLowerCase()) ||
        (c.fileNo || "").toLowerCase().includes(search.toLowerCase()) ||
        c.phone.includes(search);
      const matchesKyc = kycFilter === "ALL" || c.kycStatus === kycFilter;
      return matchesSearch && matchesKyc;
    });
  }, [customers, search, kycFilter]);

  const columns: TableColumn<CustomerRecord>[] = [
    {
      key: "memberId",
      header: t("customers.colMemberKhataId", "Member / Khata ID"),
      sortable: true,
      render: (v, row) => (
        <div>
          <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>
          {row.fileNo && (
            <p className="font-mono text-[11px] text-neutral-600">File: {row.fileNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "fullName",
      header: t("customers.colMemberName", "Member Name"),
      sortable: true,
      render: (_, row) => {
        const initials = row.fullName
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        return (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 text-xs font-extrabold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div>
              <p className="font-bold text-neutral-900">{row.fullName}</p>
              <p className="text-xs text-neutral-500">{row.phone}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: "aadhaarMasked",
      header: t("customers.colKycIds", "KYC IDs"),
      render: (_, row) => (
        <span className="font-mono text-xs text-neutral-600">
          {row.aadhaarMasked} • {row.panMasked}
        </span>
      ),
    },
    {
      key: "kycStatus",
      header: t("customers.colKycStatus", "KYC Status"),
      render: (v) => (
        <Badge dot variant={v === "Verified" ? "success" : v === "Pending" ? "warning" : "error"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "sharesCount",
      header: t("customers.colHoldings", "Holdings"),
      render: (_, row) => (
        <span className="text-xs font-medium text-neutral-700">
          {row.sharesCount} Shares • {row.fdCount} FD • {row.goldLoanCount} Gold
        </span>
      ),
    },
    { key: "joinedAt", header: t("customers.colJoined", "Joined"), render: (v) => formatDateIN(String(v)) },
    {
      key: "id",
      header: t("customers.colAction", "Action"),
      render: (_, row) => (
        <Link
          href={`/customers/${row.id}`}
          aria-label={`View profile for ${row.fullName}`}
          title="View Member Profile"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
        >
          <Eye className="h-4 w-4" />
        </Link>
      ),
    },
  ];

  const totalMembersCount = customers.length;
  const activeMembersCount = customers.filter((c) => c.accountStatus === "Active").length;
  const pendingKycCount = customers.filter((c) => c.kycStatus === "Pending").length;

  const kpis = [
    {
      label: t("customers.totalMembers", "Total Society Members"),
      value: totalMembersCount.toLocaleString("en-IN"),
      sub: t("customers.totalMembersSub", "Registered society members"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Users className="h-4 w-4" />,
    },
    {
      label: t("customers.activeMembers", "Active Members"),
      value: activeMembersCount.toLocaleString("en-IN"),
      sub: t("customers.activeMembersSub", "Transacting accounts"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <UserCheck className="h-4 w-4" />,
    },
    {
      label: t("customers.pendingKyc", "Pending KYC Queue"),
      value: String(pendingKycCount),
      sub: t("customers.pendingKycSub", "Awaiting verification"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Clock className="h-4 w-4" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Customers & KYC..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs items={[{ label: t("common.dashboard", "Dashboard"), href: "/dashboard" }, { label: t("customers.title", "Customers & KYC") }]} />
            <h1 className="text-2xl font-extrabold tracking-tight text-white">{t("customers.title", "Customers & KYC")}</h1>
            <p className="text-sm text-blue-100">
              {t("customers.subtitle", "Manage society members, onboarding records, and KYC verification status.")}
            </p>
          </div>
          <Link href="/customers/add">
            <Button
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
              icon={<UserPlus className="h-4 w-4" />}
            >
              {t("customers.onboardMember", "Onboard Member")}
            </Button>
          </Link>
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
          title={t("customers.trendTitle", "Member Onboarding & KYC Trend")}
          subtitle={t("customers.trendSubtitle", "Track new members and verified KYC progress by week or month")}
          weeklyData={trendData.weekly}
          monthlyData={trendData.monthly}
          primaryLabel={t("customers.onboardedLabel", "Onboarded")}
          secondaryLabel={t("customers.kycVerifiedLabel", "KYC Verified")}
          primaryColor="#1D5BF2"
          secondaryColor="#0B8A3E"
          icon={<Users className="h-4 w-4" />}
          iconBgClass="bg-blue-50 text-blue-700"
        />

        <Card className="rounded-2xl flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              placeholder={t("customers.searchPlaceholder", "Search by member name, TUC ID, or phone...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-full sm:w-52">
            <Select
              value={kycFilter}
              onChange={(e) => setKycFilter(e.target.value)}
              options={[
                { label: t("customers.allKyc", "All KYC Status"), value: "ALL" },
                { label: t("common.verified", "Verified"), value: "Verified" },
                { label: t("common.pending", "Pending"), value: "Pending" },
                { label: t("common.rejected", "Rejected"), value: "Rejected" },
              ]}
            />
          </div>
        </Card>

        <Table data={filtered} columns={columns} onRowClick={(row) => router.push(`/customers/${row.id}`)} />
      </div>
    </DashboardLayout>
  );
}
