"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Coins, Info } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, Button, Card, Input, Select, useToast } from "@/components/ui";
import { LIVE_GOLD_RATE_MOCK, MOCK_CUSTOMERS, MOCK_GOLD_LOAN_PRODUCTS } from "@/lib/mockData";
import { formatINR } from "@/lib/utils";
import type { GoldLoanProductRecord } from "@/types";

const GOLD_LOAN_PRODUCTS_KEY = "tarka_gold_loan_products";
const GOLD_RATE_STORAGE_KEY = "tarka_live_gold_rates";

export default function ApplyGoldLoanPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [products, setProducts] = useState<GoldLoanProductRecord[]>(MOCK_GOLD_LOAN_PRODUCTS);
  const [selectedProductId, setSelectedProductId] = useState<string>(MOCK_GOLD_LOAN_PRODUCTS[0].id);
  const [rates, setRates] = useState(LIVE_GOLD_RATE_MOCK);

  const [form, setForm] = useState({
    memberId: MOCK_CUSTOMERS[0].memberId,
    ornamentSummary: "",
    grossWeightGrams: "",
    purity: "22K",
    requestedAmount: "",
    interestRatePA: String(MOCK_GOLD_LOAN_PRODUCTS[0].interestRatePA),
    tenureMonths: String(MOCK_GOLD_LOAN_PRODUCTS[0].maxTenureMonths),
  });

  useEffect(() => {
    try {
      const savedProducts = localStorage.getItem(GOLD_LOAN_PRODUCTS_KEY);
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts) as GoldLoanProductRecord[];
        const active = parsed.filter((p) => p.status === "Active");
        if (active.length > 0) {
          setProducts(active);
          setSelectedProductId(active[0].id);
          setForm((prev) => ({
            ...prev,
            interestRatePA: String(active[0].interestRatePA),
            tenureMonths: String(active[0].maxTenureMonths),
          }));
        }
      }
      const savedRates = localStorage.getItem(GOLD_RATE_STORAGE_KEY);
      if (savedRates) {
        const parsedRates = JSON.parse(savedRates);
        if (parsedRates?.rate22KPerGram && parsedRates?.rate24KPerGram) {
          setRates(parsedRates);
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
        tenureMonths: String(prod.maxTenureMonths),
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addToast({ type: "success", message: "Gold Loan application UI submitted (no calculation logic yet)" });
    router.push("/gold-loans");
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: "Dashboard", href: "/dashboard" },
                { label: "Gold Loans", href: "/gold-loans" },
                { label: "Apply Gold Loan" },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">Gold Loan Application</h1>
            <p className="text-sm text-blue-100">
              UI-only intake form (business & valuation calculation logic will be added later).
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center">
            <Coins className="h-5 w-5 text-amber-300" />
          </div>
        </div>

        <Card className="rounded-2xl bg-linear-to-r from-amber-50 via-orange-50/40 to-white border-amber-200 flex items-start gap-3">
          <Info className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-neutral-800 space-y-1">
            <p className="font-bold text-amber-900">Gold Loan Product Rules & Live Rate (Display Reference)</p>
            <p>
              • {selectedProduct?.monthlyInterestMandatory ? "Interest mandatory each month" : "Flexible interest"} •
              Principal repayment minimum: {formatINR(selectedProduct?.minPrincipalPayment || 500)} • Max Loan-to-Value (LTV):{" "}
              {selectedProduct?.maxLtvPercent || 75}% • Fee: {selectedProduct?.processingFeeLabel || "Standard"}
            </p>
            <p>
              • Current Gold Rate: 22K {formatINR(rates.rate22KPerGram)}/g | 24K {formatINR(rates.rate24KPerGram)}/g |
              18K {formatINR(rates.rate18KPerGram)}/g
            </p>
          </div>
        </Card>

        <form onSubmit={handleSubmit}>
          <Card className="rounded-2xl space-y-5 border-t-4 border-t-amber-500">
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
                label="Gold Loan Product / Scheme *"
                value={selectedProductId}
                onChange={(e) => handleProductChange(e.target.value)}
                options={products.map((p) => ({
                  label: `${p.name} (${p.interestRatePA}% P.A. • ${p.maxLtvPercent}% Loan-to-Value (LTV))`,
                  value: p.id,
                }))}
              />
            </div>

            {selectedProduct && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center gap-4">
                <span>
                  <strong>Max Loan-to-Value (LTV):</strong> {selectedProduct.maxLtvPercent}%
                </span>
                <span>
                  <strong>Amount Limit:</strong> {formatINR(selectedProduct.minAmount)} –{" "}
                  {formatINR(selectedProduct.maxAmount)}
                </span>
                <span>
                  <strong>Tenure Range:</strong> {selectedProduct.minTenureMonths} –{" "}
                  {selectedProduct.maxTenureMonths} Months
                </span>
                <span>
                  <strong>Allowed Purities:</strong> {selectedProduct.allowedPurities}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Ornament Description *"
                placeholder="e.g. 2 Gold Bangles"
                value={form.ornamentSummary}
                onChange={(e) => setForm({ ...form, ornamentSummary: e.target.value })}
              />
              <Input
                label="Gross Weight (grams) *"
                type="number"
                step="0.1"
                placeholder="e.g. 25.5"
                value={form.grossWeightGrams}
                onChange={(e) => setForm({ ...form, grossWeightGrams: e.target.value })}
              />
              <Select
                label="Gold Purity *"
                value={form.purity}
                onChange={(e) => setForm({ ...form, purity: e.target.value })}
                options={[
                  { label: "22K (Standard)", value: "22K" },
                  { label: "24K (999)", value: "24K" },
                  { label: "18K", value: "18K" },
                ]}
              />
              <Input
                label="Requested Loan Amount (₹) *"
                type="number"
                placeholder="e.g. 150000"
                value={form.requestedAmount}
                onChange={(e) => setForm({ ...form, requestedAmount: e.target.value })}
              />
              <Input
                label="Interest Rate (% P.A.)"
                value={form.interestRatePA}
                disabled
                helperText="Auto-loaded from selected Gold Loan product"
              />
              <Input
                label="Tenure (Months) *"
                type="number"
                min={selectedProduct?.minTenureMonths || 1}
                max={selectedProduct?.maxTenureMonths || 60}
                value={form.tenureMonths}
                onChange={(e) => setForm({ ...form, tenureMonths: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border-light">
              <Button type="button" variant="outline" onClick={() => router.push("/gold-loans")}>
                Cancel
              </Button>
              <Button type="submit" icon={<CheckCircle2 className="h-4 w-4" />}>
                Save Application UI
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
