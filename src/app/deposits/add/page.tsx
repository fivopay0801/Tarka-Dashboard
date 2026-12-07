"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Landmark } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, Button, Card, Input, Select, useToast } from "@/components/ui";
import { MOCK_CUSTOMERS, MOCK_FD_PRODUCTS } from "@/lib/mockData";
import { formatINR } from "@/lib/utils";
import type { FdProductRecord } from "@/types";

const FD_PRODUCTS_STORAGE_KEY = "tarka_fd_products";

export default function AddDepositPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [products, setProducts] = useState<FdProductRecord[]>(MOCK_FD_PRODUCTS);
  const [selectedProductId, setSelectedProductId] = useState<string>(MOCK_FD_PRODUCTS[0].id);

  const [form, setForm] = useState({
    memberId: MOCK_CUSTOMERS[0].memberId,
    principal: "100000",
    tenureMonths: "12",
    interestRatePA: String(MOCK_FD_PRODUCTS[0].interestRatePA),
    payoutFrequency: "At Maturity",
    nominee: "",
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FD_PRODUCTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FdProductRecord[];
        const active = parsed.filter((p) => p.status === "Active");
        if (active.length > 0) {
          setProducts(active);
          setSelectedProductId(active[0].id);
          setForm((prev) => ({
            ...prev,
            interestRatePA: String(active[0].interestRatePA),
          }));
        }
      }
    } catch {
      // fallback to defaults
    }
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0];

  const handleProductChange = (productId: string) => {
    setSelectedProductId(productId);
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setForm((prev) => ({
        ...prev,
        interestRatePA: String(prod.interestRatePA),
        tenureMonths: String(prod.minTenureMonths),
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addToast({ type: "success", message: "FD booking UI submitted (frontend preview only)" });
    router.push("/deposits");
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: "Dashboard", href: "/dashboard" },
                { label: "Fixed Deposits (FD)", href: "/deposits" },
                { label: "Book New FD" },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">Book Fixed Deposit (FD)</h1>
            <p className="text-sm text-blue-100">Frontend UI form for creating a member FD account.</p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center">
            <Landmark className="h-5 w-5 text-white" />
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <Card className="rounded-2xl space-y-4 border-t-4 border-t-violet-500">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Member *"
                value={form.memberId}
                onChange={(e) => setForm({ ...form, memberId: e.target.value })}
                options={MOCK_CUSTOMERS.map((c) => ({
                  label: `${c.fullName} (${c.memberId})`,
                  value: c.memberId,
                }))}
              />
              <Select
                label="FD Product / Scheme *"
                value={selectedProductId}
                onChange={(e) => handleProductChange(e.target.value)}
                options={products.map((p) => ({
                  label: `${p.name} (${p.interestRatePA}% P.A.)`,
                  value: p.id,
                }))}
              />
            </div>

            {selectedProduct && (
              <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 text-xs text-violet-900 flex flex-wrap items-center gap-4">
                <span>
                  <strong>Scheme:</strong> {selectedProduct.name}
                </span>
                <span>
                  <strong>Amount Limit:</strong> {formatINR(selectedProduct.minAmount)} –{" "}
                  {formatINR(selectedProduct.maxAmount)}
                </span>
                <span>
                  <strong>Tenure Range:</strong> {selectedProduct.minTenureMonths} –{" "}
                  {selectedProduct.maxTenureMonths} Months
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Deposit Amount (₹) *"
                type="number"
                value={form.principal}
                onChange={(e) => setForm({ ...form, principal: e.target.value })}
              />
              <Input
                label="Tenure (Months) *"
                type="number"
                min={selectedProduct?.minTenureMonths || 1}
                max={selectedProduct?.maxTenureMonths || 120}
                value={form.tenureMonths}
                onChange={(e) => setForm({ ...form, tenureMonths: e.target.value })}
              />
              <Input
                label="Interest Rate (% P.A.)"
                value={form.interestRatePA}
                disabled
                helperText="Auto-loaded from selected FD product"
              />
              <Select
                label="Interest Payout Mode"
                value={form.payoutFrequency}
                onChange={(e) => setForm({ ...form, payoutFrequency: e.target.value })}
                options={[
                  { label: "At Maturity (Cumulative)", value: "At Maturity" },
                  { label: "Monthly Interest", value: "Monthly" },
                  { label: "Quarterly Interest", value: "Quarterly" },
                ]}
              />
            </div>
            <Input
              label="Nominee Name"
              placeholder="Optional nominee name"
              value={form.nominee}
              onChange={(e) => setForm({ ...form, nominee: e.target.value })}
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-border-light">
              <Button type="button" variant="outline" onClick={() => router.push("/deposits")}>
                Cancel
              </Button>
              <Button type="submit" icon={<CheckCircle2 className="h-4 w-4" />}>
                Create FD Account
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
