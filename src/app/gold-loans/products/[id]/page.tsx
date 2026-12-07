"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Coins, Percent, Power } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, useToast } from "@/components/ui";
import { MOCK_GOLD_LOAN_PRODUCTS } from "@/lib/mockData";
import { formatINR } from "@/lib/utils";
import type { GoldLoanProductRecord } from "@/types";

const GOLD_LOAN_PRODUCTS_KEY = "tarka_gold_loan_products";

export default function GoldLoanProductDetailPage() {
  const params = useParams<{ id: string }>();
  const { addToast } = useToast();
  const [products, setProducts] = useState<GoldLoanProductRecord[]>(MOCK_GOLD_LOAN_PRODUCTS);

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
      // fallback to defaults
    }
  }, []);

  const product = products.find((p) => p.id === params.id) || products[0];

  const handleToggleStatus = () => {
    const nextStatus: GoldLoanProductRecord["status"] = product.status === "Active" ? "Inactive" : "Active";
    const nextProducts = products.map((p) =>
      p.id === product.id ? { ...p, status: nextStatus } : p
    );
    setProducts(nextProducts);
    localStorage.setItem(GOLD_LOAN_PRODUCTS_KEY, JSON.stringify(nextProducts));
    addToast({
      type: nextStatus === "Active" ? "success" : "info",
      message: `${product.name} marked as ${nextStatus}`,
    });
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: "Dashboard", href: "/dashboard" },
                { label: "Gold Loans", href: "/gold-loans" },
                { label: "Gold Loan Products", href: "/gold-loans/products" },
                { label: product.code },
              ]}
            />
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-extrabold text-white">{product.name}</h1>
              <Badge dot variant={product.status === "Active" ? "success" : "neutral"}>
                {product.status}
              </Badge>
            </div>
            <p className="text-sm text-blue-100">
              Scheme Code: <span className="font-mono font-bold">{product.code}</span> • Tarka Urban Co-op Credit Society Ltd.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/gold-loans/products">
              <Button
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Products
              </Button>
            </Link>
            <Button
              variant={product.status === "Active" ? "danger" : "success"}
              className="font-bold shadow-sm"
              icon={<Power className="h-4 w-4" />}
              onClick={handleToggleStatus}
            >
              {product.status === "Active" ? "Deactivate Product" : "Activate Product"}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-amber-100 text-amber-700">
                <Percent className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Interest Rate</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{product.interestRatePA}% P.A.</p>
            <p className="text-xs text-neutral-500 mt-1">+{product.penalInterestPA}% P.A. overdue penal</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-100 text-blue-700">
                <Coins className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Max Loan-to-Value (LTV)</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{product.maxLtvPercent}%</p>
            <p className="text-xs text-neutral-500 mt-1">Allowed purities: {product.allowedPurities}</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <Calendar className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Tenure & Principal Rule</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">
              {product.minTenureMonths} – {product.maxTenureMonths} Months
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Min Principal: {formatINR(product.minPrincipalPayment)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 rounded-2xl space-y-4">
            <h2 className="text-base font-bold text-neutral-900">Gold Loan Scheme Specifications</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Product Name</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{product.name}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Scheme Code</dt>
                <dd className="font-mono font-bold text-primary-700 mt-0.5">{product.code}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Max Loan-to-Value (LTV)</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">
                  {product.maxLtvPercent}% of Assessed Gold Value
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Allowed Gold Purities</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{product.allowedPurities}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Loan Amount Limits</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">
                  {formatINR(product.minAmount)} – {formatINR(product.maxAmount)}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Min Principal Repayment</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{formatINR(product.minPrincipalPayment)}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Monthly Interest Mandatory</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">
                  {product.monthlyInterestMandatory ? "Yes (Mandatory Every Month)" : "No"}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Processing / Valuation Fee</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{product.processingFeeLabel}</dd>
              </div>
            </dl>
          </Card>

          <Card className="rounded-2xl space-y-4 flex flex-col justify-between bg-linear-to-b from-amber-50/50 to-white border-amber-200/80">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-neutral-900">Scheme Availability</h2>
                <Badge dot variant={product.status === "Active" ? "success" : "neutral"}>
                  {product.status}
                </Badge>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {product.status === "Active"
                  ? "This Gold Loan product is active and available when creating new Gold Loan applications."
                  : "This Gold Loan product is deactivated and hidden from new applications until reactivated."}
              </p>
              <div className="p-3 rounded-xl bg-white border border-border-light flex items-center gap-2.5 text-xs text-neutral-700">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    product.status === "Active" ? "text-success-600" : "text-neutral-400"
                  }`}
                />
                <span>Synced with Apply Gold Loan scheme selector</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <Button
                fullWidth
                variant={product.status === "Active" ? "danger" : "success"}
                icon={<Power className="h-4 w-4" />}
                onClick={handleToggleStatus}
              >
                {product.status === "Active" ? "Deactivate Gold Loan Product" : "Activate Gold Loan Product"}
              </Button>
              {product.status === "Active" && (
                <Link href="/gold-loans/apply" className="block">
                  <Button fullWidth variant="outline">
                    Apply Gold Loan with This Product
                  </Button>
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
