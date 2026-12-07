"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Landmark, Percent, Power } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, useToast } from "@/components/ui";
import { MOCK_FD_PRODUCTS } from "@/lib/mockData";
import { formatINR } from "@/lib/utils";
import type { FdProductRecord } from "@/types";

const FD_PRODUCTS_STORAGE_KEY = "tarka_fd_products";

export default function FdProductDetailPage() {
  const params = useParams<{ id: string }>();
  const { addToast } = useToast();
  const [products, setProducts] = useState<FdProductRecord[]>(MOCK_FD_PRODUCTS);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FD_PRODUCTS_STORAGE_KEY);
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
    const nextStatus: FdProductRecord["status"] = product.status === "Active" ? "Inactive" : "Active";
    const nextProducts = products.map((p) =>
      p.id === product.id ? { ...p, status: nextStatus } : p
    );
    setProducts(nextProducts);
    localStorage.setItem(FD_PRODUCTS_STORAGE_KEY, JSON.stringify(nextProducts));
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
                { label: "Fixed Deposits (FD)", href: "/deposits" },
                { label: "FD Products", href: "/deposits/products" },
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
            <Link href="/deposits/products">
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

        {/* Highlight KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-100 text-blue-700">
                <Percent className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Interest Rate</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{product.interestRatePA}% P.A.</p>
            <p className="text-xs text-neutral-500 mt-1">Per annum return rate</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-violet-100 text-violet-700">
                <Landmark className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Amount Limits</p>
            </div>
            <p className="text-xl font-extrabold text-neutral-900">
              {formatINR(product.minAmount)} – {formatINR(product.maxAmount)}
            </p>
            <p className="text-xs text-neutral-500 mt-1">Minimum to Maximum principal</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <Calendar className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Tenure Range</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">
              {product.minTenureMonths} – {product.maxTenureMonths} Months
            </p>
            <p className="text-xs text-neutral-500 mt-1">Permitted deposit duration</p>
          </div>
        </div>

        {/* Detailed Parameter Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 rounded-2xl space-y-4">
            <h2 className="text-base font-bold text-neutral-900">FD Product Specifications</h2>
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
                <dt className="text-xs text-neutral-500">Minimum Deposit Amount</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{formatINR(product.minAmount)}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Maximum Deposit Amount</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{formatINR(product.maxAmount)}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Tenure Bounds</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">
                  {product.minTenureMonths} Months to {product.maxTenureMonths} Months
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Interest Payout Mode</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{product.payoutMode}</dd>
              </div>
            </dl>
          </Card>

          <Card className="rounded-2xl space-y-4 flex flex-col justify-between bg-linear-to-b from-blue-50/50 to-white border-blue-200/80">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-neutral-900">Scheme Availability</h2>
                <Badge dot variant={product.status === "Active" ? "success" : "neutral"}>
                  {product.status}
                </Badge>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {product.status === "Active"
                  ? "This FD product is currently active and selectable when booking new member Fixed Deposits."
                  : "This FD product is deactivated and hidden from new FD bookings until reactivated."}
              </p>
              <div className="p-3 rounded-xl bg-white border border-border-light flex items-center gap-2.5 text-xs text-neutral-700">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    product.status === "Active" ? "text-success-600" : "text-neutral-400"
                  }`}
                />
                <span>Synced with Book New FD scheme selector</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <Button
                fullWidth
                variant={product.status === "Active" ? "danger" : "success"}
                icon={<Power className="h-4 w-4" />}
                onClick={handleToggleStatus}
              >
                {product.status === "Active" ? "Deactivate FD Product" : "Activate FD Product"}
              </Button>
              {product.status === "Active" && (
                <Link href="/deposits/add" className="block">
                  <Button fullWidth variant="outline">
                    Book FD with This Product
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
