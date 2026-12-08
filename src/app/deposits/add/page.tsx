"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Landmark } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, Button, Card, Input, Select, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapBackendFdProduct, mapMemberToCustomer, tarkaApi } from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { CustomerRecord, FdProductRecord } from "@/types";

export default function AddDepositPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<FdProductRecord[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    memberId: "",
    principal: "100000",
    tenureMonths: "12",
    interestRatePA: "",
    payoutFrequency: "maturity" as "maturity" | "monthly",
    nominee: "",
  });

  useEffect(() => {
    if (!isBackendSession) return;
    let cancelled = false;
    Promise.all([tarkaApi.getMembers(), tarkaApi.getFdProducts()])
      .then(([memberRows, productRows]) => {
        if (cancelled) return;
        const mappedMembers = memberRows.map(mapMemberToCustomer);
        const activeProducts = productRows
          .map(mapBackendFdProduct)
          .filter((p) => p.status === "Active");
        setCustomers(mappedMembers);
        setProducts(activeProducts);
        if (mappedMembers.length > 0) {
          setForm((prev) => ({
            ...prev,
            memberId: prev.memberId || mappedMembers[0].memberId,
          }));
        }
        if (activeProducts.length > 0) {
          const first = activeProducts[0];
          setSelectedProductId(first.id);
          setForm((prev) => ({
            ...prev,
            interestRatePA: String(first.interestRatePA),
            tenureMonths: String(first.minTenureMonths),
            payoutFrequency: first.payoutMode === "Monthly" ? "monthly" : "maturity",
          }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load members or FD products",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0];

  const handleProductChange = (productId: string) => {
    setSelectedProductId(productId);
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setForm((prev) => ({
        ...prev,
        interestRatePA: String(prod.interestRatePA),
        tenureMonths: String(prod.minTenureMonths),
        payoutFrequency: prod.payoutMode === "Monthly" ? "monthly" : "maturity",
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const principalNum = Number(form.principal);
    if (!Number.isFinite(principalNum) || principalNum <= 0) {
      addToast({ type: "error", message: "Please enter a valid deposit amount" });
      return;
    }

    if (isBackendSession) {
      if (!form.memberId || !selectedProductId) {
        addToast({ type: "error", message: "Please select both a member and an active FD product" });
        return;
      }
      setIsSubmitting(true);
      try {
        const created = await tarkaApi.openFixedDeposit({
          member_id: form.memberId,
          fd_product_id: Number(selectedProductId),
          principal_amount: principalNum,
          payout_type: form.payoutFrequency,
          nominee_name: form.nominee.trim() || undefined,
        });
        addToast({
          type: "success",
          message: `Fixed Deposit ${created.fd_number} booked successfully`,
        });
        router.push("/deposits");
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to book Fixed Deposit",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    addToast({ type: "success", message: "FD booking UI submitted (frontend preview only)" });
    router.push("/deposits");
  };

  const payoutOptions =
    selectedProduct?.payoutMode === "Monthly"
      ? [{ label: "Monthly Interest", value: "monthly" }]
      : selectedProduct?.payoutMode === "At Maturity"
      ? [{ label: "At Maturity (Cumulative)", value: "maturity" }]
      : [
          { label: "At Maturity (Cumulative)", value: "maturity" },
          { label: "Monthly Interest", value: "monthly" },
        ];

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
            <p className="text-sm text-blue-100">Create a new Fixed Deposit account for a registered member.</p>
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
                options={customers.map((c) => ({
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
                  <strong>Tenure:</strong> {selectedProduct.minTenureMonths} Months
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Deposit Amount (₹) *"
                type="number"
                min={selectedProduct?.minAmount || 1000}
                max={selectedProduct?.maxAmount || undefined}
                value={form.principal}
                onChange={(e) => setForm({ ...form, principal: e.target.value })}
                required
              />
              <Input
                label="Tenure (Months)"
                type="number"
                value={form.tenureMonths}
                disabled
                helperText="Configured by selected FD product"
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
                onChange={(e) =>
                  setForm({ ...form, payoutFrequency: e.target.value as "maturity" | "monthly" })
                }
                options={payoutOptions}
              />
            </div>
            <Input
              label="Nominee Name"
              placeholder="Optional nominee full name"
              value={form.nominee}
              onChange={(e) => setForm({ ...form, nominee: e.target.value })}
            />
            <div className="flex justify-end gap-3 pt-4 border-t border-border-light">
              <Button type="button" variant="outline" onClick={() => router.push("/deposits")}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} icon={<CheckCircle2 className="h-4 w-4" />}>
                {isSubmitting ? "Booking FD..." : "Book Fixed Deposit"}
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
