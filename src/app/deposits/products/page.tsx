"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, Landmark, Percent, Plus, Search, ShieldCheck } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  PageLoader,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapBackendFdProduct, tarkaApi } from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { FdProductRecord } from "@/types";

export default function FdProductsPage() {
  const router = useRouter();
  const { isBackendSession, can } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [products, setProducts] = useState<FdProductRecord[]>([]);
  const [search, setSearch] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    interestRatePA: "8.75",
    tenureMonths: "12",
    minAmount: "10000",
    maxAmount: "",
    payoutMode: "All Modes" as FdProductRecord["payoutMode"],
    prematurePayoutPercent: "60",
    isActive: true,
  });

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    tarkaApi
      .getFdProducts()
      .then((rows) => {
        if (!cancelled) setProducts(rows.map(mapBackendFdProduct));
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load FD products",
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

  const canManageProducts = can("deposits:create");

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !isBackendSession) return;

    const minAmount = Number(form.minAmount);
    const maxAmount = form.maxAmount.trim() !== "" ? Number(form.maxAmount) : null;
    const tenureMonths = Number(form.tenureMonths);
    const rate = Number(form.interestRatePA);
    const prematurePayoutPct = Number(form.prematurePayoutPercent);
    const prematurePenaltyPct = Math.round((100 - prematurePayoutPct) * 100) / 100;

    if (!form.name.trim()) {
      addToast({ type: "error", message: "Please enter an FD product name" });
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0 || rate > 50) {
      addToast({ type: "error", message: "Interest rate must be between 0.01% and 50%" });
      return;
    }
    if (!Number.isInteger(tenureMonths) || tenureMonths < 1) {
      addToast({ type: "error", message: "Tenure must be a whole number of months (minimum 1)" });
      return;
    }
    if (!Number.isFinite(minAmount) || minAmount <= 0) {
      addToast({ type: "error", message: "Minimum amount must be greater than ₹0" });
      return;
    }
    if (maxAmount !== null && (!Number.isFinite(maxAmount) || maxAmount < minAmount)) {
      addToast({ type: "error", message: "Maximum amount must be greater than or equal to Minimum amount" });
      return;
    }
    if (!Number.isFinite(prematurePayoutPct) || prematurePayoutPct < 0 || prematurePayoutPct > 100) {
      addToast({ type: "error", message: "Premature earned interest payout % must be between 0 and 100" });
      return;
    }

    const payoutType =
      form.payoutMode === "At Maturity"
        ? "maturity"
        : form.payoutMode === "Monthly"
        ? "monthly"
        : "both";

    setIsSubmitting(true);
    try {
      const created = await tarkaApi.createFdProduct({
        name: form.name.trim(),
        tenure_months: tenureMonths,
        interest_rate: rate,
        min_amount: minAmount,
        max_amount: maxAmount,
        payout_type: payoutType,
        premature_payout_percent: prematurePayoutPct,
        premature_penalty_percent: prematurePenaltyPct,
        is_active: form.isActive,
      });
      setProducts((prev) => [mapBackendFdProduct(created), ...prev]);
      setIsAddOpen(false);
      setForm({
        name: "",
        interestRatePA: "8.75",
        tenureMonths: "12",
        minAmount: "10000",
        maxAmount: "",
        payoutMode: "All Modes",
        prematurePayoutPercent: "60",
        isActive: true,
      });
      addToast({ type: "success", message: `FD Product "${created.name}" created` });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to create FD product",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase())
  );

  const highestRate = products.reduce((max, p) => Math.max(max, p.interestRatePA), 0);
  const activeCount = products.filter((p) => p.status === "Active").length;

  const columns: TableColumn<FdProductRecord>[] = [
    {
      key: "code",
      header: t("deposits.colCode", "Code"),
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "name",
      header: t("deposits.colProductName", "Product Name"),
      sortable: true,
      render: (v) => <span className="font-bold text-neutral-900">{String(v)}</span>,
    },
    {
      key: "interestRatePA",
      header: t("deposits.colInterestPa", "Interest (% P.A.)"),
      sortable: true,
      render: (v) => <Badge variant="info">{String(v)}% P.A.</Badge>,
    },
    {
      key: "tenureMonths",
      header: t("deposits.colTenure", "Tenure"),
      render: (v) => <span className="font-semibold text-neutral-700">{String(v)} Months</span>,
    },
    {
      key: "minAmount",
      header: t("deposits.colDepositLimits", "Deposit Limits"),
      render: (_, row) => (
        <span className="font-semibold text-neutral-800">
          {formatINR(row.minAmount)} – {row.maxAmount !== null ? formatINR(row.maxAmount) : "No Limit"}
        </span>
      ),
    },
    { key: "payoutMode", header: t("deposits.colPayoutMode", "Payout Mode") },
    {
      key: "prematurePayoutPercent",
      header: t("deposits.colPrematureRule", "Premature Rule"),
      render: (_, row) => (
        <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full whitespace-nowrap">
          {row.prematurePayoutPercent}% Paid / {row.prematurePenaltyPercent}% Penalty
        </span>
      ),
    },
    {
      key: "status",
      header: t("deposits.colStatus", "Status"),
      render: (v) => <Badge dot variant={v === "Active" ? "success" : "neutral"}>{String(v)}</Badge>,
    },
    {
      key: "id",
      header: t("deposits.colAction", "Action"),
      render: (_, row) => (
        <Link
          href={`/deposits/products/${row.id}`}
          aria-label={`View details for ${row.name}`}
          title="View & Edit Product"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
        >
          <Eye className="h-4 w-4" />
        </Link>
      ),
    },
  ];

  const kpis = [
    {
      label: t("deposits.totalFdProducts", "Total FD Products"),
      value: String(products.length),
      sub: t("deposits.totalFdProductsSub", "Pre-configured society schemes"),
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconClass: "bg-violet-100 text-violet-700",
      icon: <Landmark className="h-4 w-4" />,
    },
    {
      label: t("deposits.activeSchemes", "Active Schemes"),
      value: String(activeCount),
      sub: t("deposits.activeSchemesSub", "Selectable for new FD bookings"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: t("deposits.highestInterestRate", "Highest Interest Rate"),
      value: `${highestRate}% P.A.`,
      sub: t("deposits.highestInterestRateSub", "Top FD scheme yield"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Percent className="h-4 w-4" />,
    },
  ];

  const previewPenalty = Math.max(0, Math.round((100 - (Number(form.prematurePayoutPercent) || 0)) * 100) / 100);

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading FD Products..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("deposits.title", "Fixed Deposits (FD)"), href: "/deposits" },
                { label: t("depositProducts.breadcrumb", "FD Products") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("depositProducts.title", "FD Products & Schemes")}</h1>
            <p className="text-sm text-blue-100">
              {t("depositProducts.subtitle", "Manage society Fixed Deposit schemes, interest rates, tenures, and premature penalty rules.")}
            </p>
          </div>
          {canManageProducts && (
            <Button
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setIsAddOpen(true)}
            >
              {t("depositProducts.addProduct", "Add FD Product")}
            </Button>
          )}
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

        <Card className="rounded-2xl">
          <Input
            placeholder="Search FD product by name or scheme code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        <Table data={filtered} columns={columns} onRowClick={(row) => router.push(`/deposits/products/${row.id}`)} />

        <Modal
          isOpen={isAddOpen}
          onClose={() => {
            if (!isSubmitting) setIsAddOpen(false);
          }}
          title={t("deposits.modalAddTitle", "Add Fixed Deposit (FD) Product")}
          subtitle={t(
            "deposits.modalAddSubtitle",
            "Pre-decide rates, tenure, payout mode, limits, and premature closure penalty (products can only be deactivated later, never deleted)"
          )}
          icon={<Landmark className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isSubmitting} onClick={() => setIsAddOpen(false)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button type="submit" form="add-fd-product-form" disabled={isSubmitting}>
                {isSubmitting
                  ? t("deposits.modalSavingBtn", "Saving...")
                  : t("deposits.modalSaveBtn", "Save FD Product")}
              </Button>
            </>
          }
        >
          <form id="add-fd-product-form" onSubmit={handleCreateProduct} className="space-y-4">
            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                {t("deposits.modalSec1", "1. Scheme Terms & Rate")}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={t("deposits.modalProductName", "FD Product Name *")}
                  placeholder={t("deposits.modalProductNamePh", "e.g. Tarka Suraksha 12M FD")}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
                <Input
                  label={t("deposits.modalInterestRate", "Interest Rate (% P.A.) *")}
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="50"
                  value={form.interestRatePA}
                  onChange={(e) => setForm({ ...form, interestRatePA: e.target.value })}
                  required
                />
                <Input
                  label={t("deposits.modalFixedTenure", "Fixed Tenure (Months) *")}
                  type="number"
                  min={1}
                  step={1}
                  value={form.tenureMonths}
                  onChange={(e) => setForm({ ...form, tenureMonths: e.target.value })}
                  required
                />
                <Select
                  label={t("deposits.modalPayoutMode", "Allowed Payout Mode")}
                  value={form.payoutMode}
                  onChange={(e) => setForm({ ...form, payoutMode: e.target.value as FdProductRecord["payoutMode"] })}
                  options={[
                    { label: t("deposits.modalPayoutAll", "All Modes (Maturity & Monthly)"), value: "All Modes" },
                    { label: t("deposits.modalPayoutMaturity", "At Maturity Only"), value: "At Maturity" },
                    { label: t("deposits.modalPayoutMonthly", "Monthly Interest Only"), value: "Monthly" },
                  ]}
                />
              </div>
            </div>

            <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary-800">
                {t("deposits.modalSec2", "2. Deposit Limits & Status")}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Input
                  label={t("deposits.modalMinAmount", "Minimum Amount (₹) *")}
                  type="number"
                  min={1}
                  value={form.minAmount}
                  onChange={(e) => setForm({ ...form, minAmount: e.target.value })}
                  required
                />
                <Input
                  label={t("deposits.modalMaxAmount", "Maximum Amount (₹)")}
                  type="number"
                  min={1}
                  placeholder={t("deposits.modalMaxAmountPh", "Blank = No limit")}
                  value={form.maxAmount}
                  onChange={(e) => setForm({ ...form, maxAmount: e.target.value })}
                />
                <Select
                  label={t("deposits.modalInitialStatus", "Initial Status")}
                  value={form.isActive ? "Active" : "Inactive"}
                  onChange={(e) => setForm({ ...form, isActive: e.target.value === "Active" })}
                  options={[
                    { label: t("deposits.statusActive", "Active"), value: "Active" },
                    { label: "Inactive", value: "Inactive" },
                  ]}
                />
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                <ShieldCheck className="h-4 w-4 text-amber-700" />
                <span>{t("deposits.modalSec3", "3. Premature Closure Policy")}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={t("deposits.modalPayablePct", "Payable % of Earned Interest *")}
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={form.prematurePayoutPercent}
                  onChange={(e) => setForm({ ...form, prematurePayoutPercent: e.target.value })}
                  helperText={t("deposits.modalPayableHelp", "Default 60% of accrued interest till closure day")}
                  required
                />
                <Input
                  label={t("deposits.modalPenaltyPct", "Penalty Deducted (%)")}
                  value={`${previewPenalty}%`}
                  disabled
                  helperText={t("deposits.modalPenaltyHelp", "Automatically 100% − Payable %")}
                />
              </div>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
