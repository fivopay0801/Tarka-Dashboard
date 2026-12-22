"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Landmark, Pencil, Percent, Power, ShieldCheck } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, Input, Modal, PageLoader, Select, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapBackendFdProduct, tarkaApi } from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { FdProductRecord } from "@/types";

export default function FdProductDetailPage() {
  const params = useParams<{ id: string }>();
  const { isBackendSession, can } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [products, setProducts] = useState<FdProductRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isToggling, setIsToggling] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    interestRatePA: "",
    tenureMonths: "",
    minAmount: "",
    maxAmount: "",
    payoutMode: "All Modes" as FdProductRecord["payoutMode"],
    prematurePayoutPercent: "60",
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
            message: err instanceof Error ? err.message : "Failed to load FD product",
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

  const product = products.find((p) => p.id === params.id) || null;
  const canManage = can("deposits:create");

  const openEditModal = () => {
    if (!product) return;
    setEditForm({
      name: product.name,
      interestRatePA: String(product.interestRatePA),
      tenureMonths: String(product.tenureMonths),
      minAmount: String(product.minAmount),
      maxAmount: product.maxAmount !== null ? String(product.maxAmount) : "",
      payoutMode: product.payoutMode,
      prematurePayoutPercent: String(product.prematurePayoutPercent),
    });
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || isSaving || !isBackendSession) return;

    const rate = Number(editForm.interestRatePA);
    const tenure = Number(editForm.tenureMonths);
    const minAmt = Number(editForm.minAmount);
    const maxAmt = editForm.maxAmount.trim() !== "" ? Number(editForm.maxAmount) : null;
    const payoutPct = Number(editForm.prematurePayoutPercent);
    const penaltyPct = Math.round((100 - payoutPct) * 100) / 100;

    if (!editForm.name.trim()) {
      addToast({ type: "error", message: "Product name is required" });
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0 || rate > 50) {
      addToast({ type: "error", message: "Interest rate must be between 0.01% and 50%" });
      return;
    }
    if (!Number.isInteger(tenure) || tenure < 1) {
      addToast({ type: "error", message: "Tenure must be a positive whole number of months" });
      return;
    }
    if (!Number.isFinite(minAmt) || minAmt <= 0) {
      addToast({ type: "error", message: "Minimum amount must be greater than ₹0" });
      return;
    }
    if (maxAmt !== null && (!Number.isFinite(maxAmt) || maxAmt < minAmt)) {
      addToast({ type: "error", message: "Maximum amount must be >= Minimum amount" });
      return;
    }
    if (!Number.isFinite(payoutPct) || payoutPct < 0 || payoutPct > 100) {
      addToast({ type: "error", message: "Premature payout % must be between 0 and 100" });
      return;
    }

    const payout_type =
      editForm.payoutMode === "At Maturity"
        ? "maturity"
        : editForm.payoutMode === "Monthly"
        ? "monthly"
        : "both";

    setIsSaving(true);
    try {
      const updated = await tarkaApi.updateFdProduct(product.id, {
        name: editForm.name.trim(),
        interest_rate: rate,
        tenure_months: tenure,
        min_amount: minAmt,
        max_amount: maxAmt,
        payout_type,
        premature_payout_percent: payoutPct,
        premature_penalty_percent: penaltyPct,
      });
      const mapped = mapBackendFdProduct(updated);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? mapped : p)));
      setIsEditOpen(false);
      addToast({ type: "success", message: `Updated FD Product "${mapped.name}"` });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update FD product",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!product || isToggling || !isBackendSession) return;
    const nextStatus: FdProductRecord["status"] = product.status === "Active" ? "Inactive" : "Active";
    setIsToggling(true);
    try {
      const updated = await tarkaApi.updateFdProduct(product.id, {
        is_active: nextStatus === "Active",
      });
      const mapped = mapBackendFdProduct(updated);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? mapped : p)));
      addToast({
        type: nextStatus === "Active" ? "success" : "info",
        message: `${mapped.name} marked as ${nextStatus}`,
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update FD product status",
      });
    } finally {
      setIsToggling(false);
    }
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading FD Product..." />
      </DashboardLayout>
    );
  }

  if (!product) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Link
            href="/deposits/products"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Products
          </Link>
          <Card className="rounded-2xl p-8 text-center text-sm text-neutral-600">
            FD product not found.
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  const editPenaltyPreview = Math.max(0, Math.round((100 - (Number(editForm.prematurePayoutPercent) || 0)) * 100) / 100);

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("deposits.title", "Fixed Deposits (FD)"), href: "/deposits" },
                { label: t("depositProducts.breadcrumb", "FD Products"), href: "/deposits/products" },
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
              Scheme Code: <span className="font-mono font-bold">{product.code}</span> • FD products can only be deactivated (never deleted) to protect existing member deposits.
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
            {canManage && (
              <>
                <Button
                  className="bg-white text-primary-800 hover:bg-blue-50 font-bold"
                  icon={<Pencil className="h-4 w-4" />}
                  onClick={openEditModal}
                >
                  Edit Product
                </Button>
                <Button
                  variant={product.status === "Active" ? "danger" : "success"}
                  className="font-bold shadow-sm"
                  disabled={isToggling}
                  icon={<Power className="h-4 w-4" />}
                  onClick={handleToggleStatus}
                >
                  {product.status === "Active" ? "Deactivate Product" : "Activate Product"}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-100 text-blue-700">
                <Percent className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Interest Rate</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{product.interestRatePA}% P.A.</p>
            <p className="text-xs text-neutral-500 mt-1">Inherited automatically on FD booking</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-violet-100 text-violet-700">
                <Landmark className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Deposit Limits</p>
            </div>
            <p className="text-xl font-extrabold text-neutral-900">
              {formatINR(product.minAmount)} – {product.maxAmount !== null ? formatINR(product.maxAmount) : "No Limit"}
            </p>
            <p className="text-xs text-neutral-500 mt-1">Minimum to Maximum principal</p>
          </div>

          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <Calendar className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Fixed Tenure</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{product.tenureMonths} Months</p>
            <p className="text-xs text-neutral-500 mt-1">Fixed scheme duration</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 rounded-2xl space-y-4">
            <h2 className="text-base font-bold text-neutral-900">{t("depositProducts.specsTitle", "FD Product Specifications & Penalty Policy")}</h2>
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
                <dd className="font-bold text-neutral-900 mt-0.5">
                  {product.maxAmount !== null ? formatINR(product.maxAmount) : "No Upper Limit"}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Fixed Tenure</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{product.tenureMonths} Months</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light">
                <dt className="text-xs text-neutral-500">Allowed Payout Mode</dt>
                <dd className="font-bold text-neutral-900 mt-0.5">{product.payoutMode}</dd>
              </div>
            </dl>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-amber-950">
                <p className="font-extrabold">Premature Closure Rule (Pre-Decided)</p>
                <p>
                  If a member closes their FD before maturity, they receive{" "}
                  <strong>{product.prematurePayoutPercent}%</strong> of accrued interest earned on their principal till that date, and{" "}
                  <strong>{product.prematurePenaltyPercent}%</strong> is deducted as premature closure penalty.
                </p>
              </div>
            </div>
          </Card>

          <Card className="rounded-2xl space-y-4 flex flex-col justify-between bg-linear-to-b from-blue-50/50 to-white border-blue-200/80">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-neutral-900">{t("depositProducts.availabilityTitle", "Scheme Availability")}</h2>
                <Badge dot variant={product.status === "Active" ? "success" : "neutral"}>
                  {product.status}
                </Badge>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {product.status === "Active"
                  ? "This FD product is active and selectable when booking new member Fixed Deposits."
                  : "This FD product is deactivated and hidden from new FD bookings. Existing FDs remain intact."}
              </p>
              <div className="p-3 rounded-xl bg-white border border-border-light flex items-center gap-2.5 text-xs text-neutral-700">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    product.status === "Active" ? "text-success-600" : "text-neutral-400"
                  }`}
                />
                <span>Terms automatically lock on FD booking</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              {canManage && (
                <Button
                  fullWidth
                  variant={product.status === "Active" ? "danger" : "success"}
                  disabled={isToggling}
                  icon={<Power className="h-4 w-4" />}
                  onClick={handleToggleStatus}
                >
                  {product.status === "Active" ? "Deactivate FD Product" : "Activate FD Product"}
                </Button>
              )}
              {product.status === "Active" && canManage && (
                <Link href="/deposits/add" className="block">
                  <Button fullWidth variant="outline">
                    Book FD with This Product
                  </Button>
                </Link>
              )}
            </div>
          </Card>
        </div>

        <Modal
          isOpen={isEditOpen}
          onClose={() => {
            if (!isSaving) setIsEditOpen(false);
          }}
          title="Edit FD Product Terms"
          subtitle="Updates apply only to newly booked FDs; existing FDs retain their original snapshotted terms."
          icon={<Pencil className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isSaving} onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="edit-fd-product-form" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save Changes"}
              </Button>
            </>
          }
        >
          <form id="edit-fd-product-form" onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="FD Product Name *"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                required
              />
              <Input
                label="Interest Rate (% P.A.) *"
                type="number"
                step="0.05"
                min="0.1"
                max="50"
                value={editForm.interestRatePA}
                onChange={(e) => setEditForm({ ...editForm, interestRatePA: e.target.value })}
                required
              />
              <Input
                label="Fixed Tenure (Months) *"
                type="number"
                min={1}
                step={1}
                value={editForm.tenureMonths}
                onChange={(e) => setEditForm({ ...editForm, tenureMonths: e.target.value })}
                required
              />
              <Select
                label="Allowed Payout Mode"
                value={editForm.payoutMode}
                onChange={(e) => setEditForm({ ...editForm, payoutMode: e.target.value as FdProductRecord["payoutMode"] })}
                options={[
                  { label: "All Modes (Maturity & Monthly)", value: "All Modes" },
                  { label: "At Maturity Only", value: "At Maturity" },
                  { label: "Monthly Interest Only", value: "Monthly" },
                ]}
              />
              <Input
                label="Minimum Amount (₹) *"
                type="number"
                min={1}
                value={editForm.minAmount}
                onChange={(e) => setEditForm({ ...editForm, minAmount: e.target.value })}
                required
              />
              <Input
                label="Maximum Amount (₹)"
                type="number"
                min={1}
                placeholder="Blank = No limit"
                value={editForm.maxAmount}
                onChange={(e) => setEditForm({ ...editForm, maxAmount: e.target.value })}
              />
              <Input
                label="Premature Payable Interest (%) *"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={editForm.prematurePayoutPercent}
                onChange={(e) => setEditForm({ ...editForm, prematurePayoutPercent: e.target.value })}
                required
              />
              <Input
                label="Premature Penalty (%)"
                value={`${editPenaltyPreview}%`}
                disabled
              />
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
