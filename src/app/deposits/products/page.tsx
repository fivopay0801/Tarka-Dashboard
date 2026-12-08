"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, Landmark, Percent, Plus, Search } from "lucide-react";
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
import { useAuth } from "@/context/AuthContext";
import { mapBackendFdProduct, tarkaApi } from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { FdProductRecord } from "@/types";

export default function FdProductsPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const [products, setProducts] = useState<FdProductRecord[]>([]);
  const [search, setSearch] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    code: "",
    interestRatePA: "8.75",
    minAmount: "10000",
    maxAmount: "2500000",
    minTenureMonths: "6",
    maxTenureMonths: "60",
    payoutMode: "All Modes" as FdProductRecord["payoutMode"],
    status: "Active" as FdProductRecord["status"],
  });

  useEffect(() => {
    if (!isBackendSession) return;
    let cancelled = false;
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
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const persistProducts = (next: FdProductRecord[]) => {
    setProducts(next);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const minAmount = Number(form.minAmount);
    const maxAmount = Number(form.maxAmount);
    const minTenure = Number(form.minTenureMonths);
    const maxTenure = Number(form.maxTenureMonths);
    const rate = Number(form.interestRatePA);

    if (!form.name.trim()) {
      addToast({ type: "error", message: "Please enter an FD product name" });
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      addToast({ type: "error", message: "Interest percentage must be greater than 0" });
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

    if (isBackendSession) {
      try {
        const payoutType =
          form.payoutMode === "At Maturity"
            ? "maturity"
            : form.payoutMode === "Monthly"
            ? "monthly"
            : "both";
        const created = await tarkaApi.createFdProduct({
          name: form.name.trim(),
          tenure_months: maxTenure,
          interest_rate: rate,
          min_amount: minAmount,
          max_amount: maxAmount,
          payout_type: payoutType,
        });
        setProducts((prev) => [mapBackendFdProduct(created), ...prev]);
        setIsAddOpen(false);
        addToast({ type: "success", message: `FD Product "${created.name}" created in backend` });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to create FD product",
        });
      }
      return;
    }

    const created: FdProductRecord = {
      id: `fdp-${Date.now()}`,
      code: form.code.trim().toUpperCase() || `FD-SCH-${products.length + 101}`,
      name: form.name.trim(),
      interestRatePA: rate,
      minAmount,
      maxAmount,
      minTenureMonths: minTenure,
      maxTenureMonths: maxTenure,
      payoutMode: form.payoutMode,
      status: form.status,
    };

    persistProducts([created, ...products]);
    setIsAddOpen(false);
    setForm({
      name: "",
      code: "",
      interestRatePA: "8.75",
      minAmount: "10000",
      maxAmount: "2500000",
      minTenureMonths: "6",
      maxTenureMonths: "60",
      payoutMode: "All Modes",
      status: "Active",
    });
    addToast({ type: "success", message: `FD Product "${created.name}" added` });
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
      render: (v) => <Badge variant="info">{String(v)}% P.A.</Badge>,
    },
    {
      key: "minAmount",
      header: "Min - Max Amount",
      render: (_, row) => (
        <span className="font-semibold text-neutral-800">
          {formatINR(row.minAmount)} – {formatINR(row.maxAmount)}
        </span>
      ),
    },
    {
      key: "minTenureMonths",
      header: "Tenure Range",
      render: (_, row) => (
        <span className="text-neutral-700">
          {row.minTenureMonths} – {row.maxTenureMonths} Months
        </span>
      ),
    },
    { key: "payoutMode", header: "Payout Mode" },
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
          href={`/deposits/products/${row.id}`}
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
      label: "Total FD Products",
      value: String(products.length),
      sub: "Configured society schemes",
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconClass: "bg-violet-100 text-violet-700",
      icon: <Landmark className="h-4 w-4" />,
    },
    {
      label: "Active Schemes",
      value: String(activeCount),
      sub: "Available for new bookings",
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: "Highest Interest Rate",
      value: `${highestRate}% P.A.`,
      sub: "Top FD scheme yield",
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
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
                { label: "Fixed Deposits (FD)", href: "/deposits" },
                { label: "FD Products" },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">FD Products & Schemes</h1>
            <p className="text-sm text-blue-100">
              Configure Fixed Deposit product names, interest percentages, min/max amounts, and tenures.
            </p>
          </div>
          <Button
            className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setIsAddOpen(true)}
          >
            Add FD Product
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
            placeholder="Search FD product by name or scheme code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        <Table data={filtered} columns={columns} onRowClick={(row) => router.push(`/deposits/products/${row.id}`)} />

        <Modal
          isOpen={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          title="Add Fixed Deposit (FD) Product"
          subtitle="Configure deposit scheme rates, payout mode, amounts, and tenure limits"
          icon={<Landmark className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="add-fd-product-form">
                Save FD Product
              </Button>
            </>
          }
        >
          <form id="add-fd-product-form" onSubmit={handleCreateProduct} className="space-y-4">
            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                1. Scheme Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="FD Product Name *"
                  placeholder="e.g. Tarka Mahila Samruddhi FD"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
                <Input
                  label="Scheme Code"
                  placeholder="e.g. FD-MSL-24 (auto if blank)"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
                <Input
                  label="Interest Percentage (% P.A.) *"
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={form.interestRatePA}
                  onChange={(e) => setForm({ ...form, interestRatePA: e.target.value })}
                  required
                />
                <Select
                  label="Interest Payout Mode"
                  value={form.payoutMode}
                  onChange={(e) => setForm({ ...form, payoutMode: e.target.value as FdProductRecord["payoutMode"] })}
                  options={[
                    { label: "All Modes", value: "All Modes" },
                    { label: "At Maturity", value: "At Maturity" },
                    { label: "Monthly", value: "Monthly" },
                    { label: "Quarterly", value: "Quarterly" },
                  ]}
                />
              </div>
            </div>

            <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary-800">
                2. Deposit Limits, Tenure &amp; Status
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Minimum Amount (₹) *"
                  type="number"
                  min={1}
                  value={form.minAmount}
                  onChange={(e) => setForm({ ...form, minAmount: e.target.value })}
                  required
                />
                <Input
                  label="Maximum Amount (₹) *"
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
                <Select
                  label="Product Status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as FdProductRecord["status"] })}
                  options={[
                    { label: "Active", value: "Active" },
                    { label: "Inactive", value: "Inactive" },
                  ]}
                />
              </div>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
