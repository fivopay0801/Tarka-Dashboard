"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Coins, Eye, Percent, Plus, Search } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { MOCK_GOLD_LOAN_PRODUCTS } from "@/lib/mockData";
import { formatINR } from "@/lib/utils";
import type { GoldLoanProductRecord } from "@/types";

const GOLD_LOAN_PRODUCTS_KEY = "tarka_gold_loan_products";

export default function GoldLoanProductsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [products, setProducts] = useState<GoldLoanProductRecord[]>(MOCK_GOLD_LOAN_PRODUCTS);
  const [search, setSearch] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    code: "",
    interestRatePA: "12.0",
    penalInterestPA: "2.0",
    maxLtvPercent: "75",
    allowedPurities: "22K, 24K, 18K",
    minAmount: "10000",
    maxAmount: "1000000",
    minTenureMonths: "3",
    maxTenureMonths: "12",
    minPrincipalPayment: "500",
    processingFeeLabel: "0.5% (Min ₹250)",
    monthlyInterestMandatory: true,
    status: "Active" as GoldLoanProductRecord["status"],
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(GOLD_LOAN_PRODUCTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
        }
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  const persistProducts = (next: GoldLoanProductRecord[]) => {
    setProducts(next);
    localStorage.setItem(GOLD_LOAN_PRODUCTS_KEY, JSON.stringify(next));
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(form.interestRatePA);
    const penal = Number(form.penalInterestPA) || 0;
    const ltv = Number(form.maxLtvPercent);
    const minAmount = Number(form.minAmount);
    const maxAmount = Number(form.maxAmount);
    const minTenure = Number(form.minTenureMonths);
    const maxTenure = Number(form.maxTenureMonths);
    const minPrincipal = Number(form.minPrincipalPayment) || 500;

    if (!form.name.trim()) {
      addToast({ type: "error", message: "Please enter a Gold Loan product name" });
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      addToast({ type: "error", message: "Interest rate (% P.A.) must be greater than 0" });
      return;
    }
    if (!Number.isFinite(ltv) || ltv <= 0 || ltv > 90) {
      addToast({ type: "error", message: "Max Loan-to-Value (LTV) % should be between 1 and 90" });
      return;
    }
    if (minAmount <= 0 || maxAmount < minAmount) {
      addToast({ type: "error", message: "Max amount must be greater than or equal to Min amount" });
      return;
    }
    if (minTenure <= 0 || maxTenure < minTenure) {
      addToast({ type: "error", message: "Max tenure must be greater than or equal to Min tenure" });
      return;
    }

    const created: GoldLoanProductRecord = {
      id: `glp-${Date.now()}`,
      code: form.code.trim().toUpperCase() || `GL-SCH-${products.length + 101}`,
      name: form.name.trim(),
      interestRatePA: rate,
      penalInterestPA: penal,
      maxLtvPercent: ltv,
      allowedPurities: form.allowedPurities.trim() || "22K, 24K",
      minAmount,
      maxAmount,
      minTenureMonths: minTenure,
      maxTenureMonths: maxTenure,
      minPrincipalPayment: minPrincipal,
      processingFeeLabel: form.processingFeeLabel.trim() || "₹250 Flat",
      monthlyInterestMandatory: form.monthlyInterestMandatory,
      status: form.status,
    };

    persistProducts([created, ...products]);
    setIsAddOpen(false);
    setForm({
      name: "",
      code: "",
      interestRatePA: "12.0",
      penalInterestPA: "2.0",
      maxLtvPercent: "75",
      allowedPurities: "22K, 24K, 18K",
      minAmount: "10000",
      maxAmount: "1000000",
      minTenureMonths: "3",
      maxTenureMonths: "12",
      minPrincipalPayment: "500",
      processingFeeLabel: "0.5% (Min ₹250)",
      monthlyInterestMandatory: true,
      status: "Active",
    });
    addToast({ type: "success", message: `Gold Loan Product "${created.name}" added` });
  };

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = products.filter((p) => p.status === "Active").length;
  const maxLtv = products.reduce((max, p) => Math.max(max, p.maxLtvPercent), 0);

  const columns: TableColumn<GoldLoanProductRecord>[] = [
    {
      key: "code",
      header: "Code",
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "name",
      header: "Product Name",
      sortable: true,
      render: (v) => <span className="font-bold text-neutral-900">{String(v)}</span>,
    },
    {
      key: "interestRatePA",
      header: "Interest (% P.A.)",
      sortable: true,
      render: (v) => <Badge variant="warning">{String(v)}% P.A.</Badge>,
    },
    {
      key: "maxLtvPercent",
      header: "Max Loan-to-Value (LTV)",
      render: (v) => <Badge variant="info">{String(v)}%</Badge>,
    },
    {
      key: "minAmount",
      header: "Min - Max Loan",
      render: (_, row) => (
        <span className="font-semibold text-neutral-800">
          {formatINR(row.minAmount)} – {formatINR(row.maxAmount)}
        </span>
      ),
    },
    {
      key: "minTenureMonths",
      header: "Tenure",
      render: (_, row) => (
        <span>
          {row.minTenureMonths} – {row.maxTenureMonths} Months
        </span>
      ),
    },
    {
      key: "minPrincipalPayment",
      header: "Min Principal",
      render: (v) => <span className="font-bold">{formatINR(Number(v))}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (v) => <Badge dot variant={v === "Active" ? "success" : "neutral"}>{String(v)}</Badge>,
    },
    {
      key: "id",
      header: "Action",
      render: (_, row) => (
        <Link
          href={`/gold-loans/products/${row.id}`}
          aria-label={`View details for ${row.name}`}
          title="View Product Details"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
        >
          <Eye className="h-4 w-4" />
        </Link>
      ),
    },
  ];

  const kpis = [
    {
      label: "Total Gold Loan Schemes",
      value: String(products.length),
      sub: "Configured product variants",
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Coins className="h-4 w-4" />,
    },
    {
      label: "Active Schemes",
      value: String(activeCount),
      sub: "Available for applications",
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: "Highest Loan-to-Value (LTV) Cap",
      value: `${maxLtv}%`,
      sub: "Maximum % of pledged gold value lent",
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Percent className="h-4 w-4" />,
    },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: "Dashboard", href: "/dashboard" },
                { label: "Gold Loans", href: "/gold-loans" },
                { label: "Gold Loan Products" },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">Gold Loan Products & Schemes</h1>
            <p className="text-sm text-blue-100">
              Configure P.A. interest rates, Loan-to-Value (LTV) %, min/max amounts, tenures, and ₹500 min principal rules.
            </p>
          </div>
          <Button
            className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setIsAddOpen(true)}
          >
            Add Gold Loan Product
          </Button>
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
            placeholder="Search Gold Loan product by name or scheme code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        <Table data={filtered} columns={columns} onRowClick={(row) => router.push(`/gold-loans/products/${row.id}`)} />

        <Modal
          isOpen={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          title="Add Gold Loan Product"
          subtitle="Set interest rate, Loan-to-Value (LTV) cap, loan limits, and repayment rules"
          icon={<Coins className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="add-gl-product-form">
                Save Gold Loan Product
              </Button>
            </>
          }
        >
          <form id="add-gl-product-form" onSubmit={handleCreateProduct} className="space-y-4">
            {/* Section 1: Scheme Details */}
            <div className="rounded-xl border border-border-light bg-neutral-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                  1. Scheme Details
                </h4>
                <span className="text-[11px] font-medium text-neutral-500">Basic product setup</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Product Name *"
                  placeholder="e.g. Tarka Express Gold Loan"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
                <Input
                  label="Scheme Code"
                  placeholder="e.g. GL-EXP-12 (auto if blank)"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
                <Input
                  label="Allowed Gold Purities"
                  placeholder="e.g. 22K, 24K, 18K"
                  value={form.allowedPurities}
                  onChange={(e) => setForm({ ...form, allowedPurities: e.target.value })}
                />
                <Select
                  label="Product Status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as GoldLoanProductRecord["status"] })}
                  options={[
                    { label: "Active", value: "Active" },
                    { label: "Inactive", value: "Inactive" },
                  ]}
                />
              </div>
            </div>

            {/* Section 2: Interest & Loan-to-Value (LTV) */}
            <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary-800">
                  2. Interest &amp; Loan-to-Value (LTV)
                </h4>
                <span className="text-[11px] font-medium text-primary-700/80">Rates &amp; gold valuation cap</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Interest Rate (% P.A.) *"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={form.interestRatePA}
                  onChange={(e) => setForm({ ...form, interestRatePA: e.target.value })}
                  required
                />
                <Input
                  label="Overdue Penal Rate (% P.A.)"
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.penalInterestPA}
                  onChange={(e) => setForm({ ...form, penalInterestPA: e.target.value })}
                />
                <Input
                  label="Max Loan-to-Value (LTV) % *"
                  type="number"
                  min="1"
                  max="90"
                  value={form.maxLtvPercent}
                  onChange={(e) => setForm({ ...form, maxLtvPercent: e.target.value })}
                  helperText="Max % of assessed gold value lent"
                  required
                />
                <Input
                  label="Processing / Valuation Fee"
                  placeholder="e.g. 0.5% (Min ₹250)"
                  value={form.processingFeeLabel}
                  onChange={(e) => setForm({ ...form, processingFeeLabel: e.target.value })}
                />
              </div>
            </div>

            {/* Section 3: Loan Limits, Tenure & Repayment */}
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/35 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                  3. Loan Limits, Tenure &amp; Repayment
                </h4>
                <span className="text-[11px] font-medium text-amber-800/80">Amount &amp; repayment rules</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Minimum Loan Amount (₹) *"
                  type="number"
                  min={1}
                  value={form.minAmount}
                  onChange={(e) => setForm({ ...form, minAmount: e.target.value })}
                  required
                />
                <Input
                  label="Maximum Loan Amount (₹) *"
                  type="number"
                  min={1}
                  value={form.maxAmount}
                  onChange={(e) => setForm({ ...form, maxAmount: e.target.value })}
                  required
                />
                <Input
                  label="Minimum Tenure (Months) *"
                  type="number"
                  min={1}
                  value={form.minTenureMonths}
                  onChange={(e) => setForm({ ...form, minTenureMonths: e.target.value })}
                  required
                />
                <Input
                  label="Maximum Tenure (Months) *"
                  type="number"
                  min={1}
                  value={form.maxTenureMonths}
                  onChange={(e) => setForm({ ...form, maxTenureMonths: e.target.value })}
                  required
                />
                <Input
                  label="Min Principal Payment (₹)"
                  type="number"
                  min={1}
                  value={form.minPrincipalPayment}
                  onChange={(e) => setForm({ ...form, minPrincipalPayment: e.target.value })}
                  helperText="Minimum ₹500 per society policy"
                />
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-neutral-700">Interest Collection Rule</span>
                  <label className="flex items-start gap-2.5 px-3 py-2.5 rounded-stripe border border-border bg-white cursor-pointer hover:border-primary-300 transition-colors">
                    <input
                      type="checkbox"
                      checked={form.monthlyInterestMandatory}
                      onChange={(e) => setForm({ ...form, monthlyInterestMandatory: e.target.checked })}
                      className="h-4 w-4 mt-0.5 rounded text-primary-600 focus:ring-primary-500"
                    />
                    <div className="leading-tight">
                      <span className="block text-xs font-bold text-neutral-900">Monthly Interest Mandatory</span>
                      <span className="block text-[11px] text-neutral-500 mt-0.5">
                        Collect interest every month
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
