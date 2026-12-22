"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Info, Landmark, ShieldCheck } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { TransactionSuccessAnimation } from "@/components/ui/TransactionSuccessAnimation";
import {
  Breadcrumbs,
  buildPaymentDetailsPayload,
  Button,
  Card,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  Input,
  isPaymentModeValid,
  PageLoader,
  PaymentModeDetailsInput,
  Select,
  useToast,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapBackendFdProduct, mapMemberToCustomer, tarkaApi } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CashDenominationsPayload,
  CustomerRecord,
  FdProductRecord,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function computeMaturityPreview(
  principal: number,
  tenureMonths: number,
  ratePA: number,
  payoutType: "maturity" | "monthly"
) {
  if (!Number.isFinite(principal) || principal <= 0 || tenureMonths <= 0 || ratePA <= 0) {
    return { expectedInterest: 0, maturityAmount: 0 };
  }
  const years = tenureMonths / 12;
  let maturityAmount = principal;
  if (payoutType === "maturity") {
    const quarters = tenureMonths / 3;
    maturityAmount = round2(principal * Math.pow(1 + ratePA / 100 / 4, quarters));
  } else {
    const simpleInterest = round2(principal * (ratePA / 100) * years);
    maturityAmount = round2(principal + simpleInterest);
  }
  return {
    expectedInterest: round2(Math.max(0, maturityAmount - principal)),
    maturityAmount,
  };
}

export default function AddDepositPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<FdProductRecord[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successAnim, setSuccessAnim] = useState<{ title: string; amount: string; subtitle: string } | null>(null);

  const [form, setForm] = useState({
    memberId: "",
    principal: "100000",
    payoutFrequency: "maturity" as "maturity" | "monthly",
    nominee: "",
    paymentMode: "Cash" as PaymentMode,
  });

  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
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
            principal: String(Math.max(first.minAmount, Number(prev.principal) || first.minAmount)),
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
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0] || null;

  const handleProductChange = (productId: string) => {
    setSelectedProductId(productId);
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setForm((prev) => ({
        ...prev,
        payoutFrequency: prod.payoutMode === "Monthly" ? "monthly" : "maturity",
      }));
    }
  };

  const principalNum = Number(form.principal) || 0;
  const { expectedInterest, maturityAmount } = useMemo(() => {
    if (!selectedProduct) return { expectedInterest: 0, maturityAmount: 0 };
    return computeMaturityPreview(
      principalNum,
      selectedProduct.tenureMonths,
      selectedProduct.interestRatePA,
      form.payoutFrequency
    );
  }, [selectedProduct, principalNum, form.payoutFrequency]);

  const estimatedMaturityDate = useMemo(() => {
    if (!selectedProduct) return "—";
    const dt = new Date();
    dt.setMonth(dt.getMonth() + selectedProduct.tenureMonths);
    return formatDateIN(dt.toISOString().slice(0, 10));
  }, [selectedProduct]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !isBackendSession) return;

    if (!form.memberId || !selectedProduct) {
      addToast({ type: "error", message: "Please select both a member and an active FD product" });
      return;
    }

    if (!Number.isFinite(principalNum) || principalNum <= 0) {
      addToast({ type: "error", message: "Please enter a valid deposit amount" });
      return;
    }
    if (principalNum < selectedProduct.minAmount) {
      addToast({
        type: "error",
        message: `Minimum deposit for ${selectedProduct.name} is ${formatINR(selectedProduct.minAmount)}`,
      });
      return;
    }
    if (selectedProduct.maxAmount !== null && principalNum > selectedProduct.maxAmount) {
      addToast({
        type: "error",
        message: `Maximum deposit for ${selectedProduct.name} is ${formatINR(selectedProduct.maxAmount)}`,
      });
      return;
    }

    if (!isPaymentModeValid(form.paymentMode, paymentDetails, cashDenominations, principalNum)) {
      addToast({
        type: "error",
        message:
          form.paymentMode === "Cash"
            ? `Cash denominations total (${formatINR(cashDenominations.total)}) must equal deposit amount (${formatINR(principalNum)})`
            : `Please complete all required ${form.paymentMode} payment details`,
      });
      return;
    }

    if (form.paymentMode === "Cash" && !Number.isInteger(principalNum)) {
      addToast({ type: "error", message: "Cash deposits must be a whole rupee amount" });
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await tarkaApi.openFixedDeposit({
        member_id: form.memberId,
        fd_product_id: Number(selectedProduct.id),
        principal_amount: principalNum,
        payout_type: form.payoutFrequency,
        nominee_name: form.nominee.trim() || undefined,
        payment_mode: form.paymentMode,
        cash_denominations: form.paymentMode === "Cash" ? cashDenominations : undefined,
        payment_details: buildPaymentDetailsPayload(form.paymentMode, paymentDetails),
      });
      addToast({
        type: "success",
        message: `Fixed Deposit ${created.fd_number} booked successfully (${form.paymentMode})`,
      });
      setSuccessAnim({
        title: t("deposits.bookNewFd", "Book New FD"),
        amount: formatINR(Number(form.principal) || 0),
        subtitle: `${created.fd_number} • ${form.paymentMode}`,
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to book Fixed Deposit",
      });
    } finally {
      setIsSubmitting(false);
    }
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

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Deposit Form..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("deposits.title", "Fixed Deposits (FD)"), href: "/deposits" },
                { label: t("depositAdd.breadcrumb", "Book FD") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("depositAdd.title", "Book Fixed Deposit (FD)")}</h1>
            <p className="text-sm text-blue-100">
              {t("depositAdd.subtitle", "Select a member and FD scheme, verify maturity payout, and collect deposit.")}
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center">
            <Landmark className="h-5 w-5 text-white" />
          </div>
        </div>

        {!isLoading && (customers.length === 0 || products.length === 0) ? (
          <Card className="rounded-2xl p-6 space-y-3 border-amber-200 bg-amber-50/50">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-2 text-sm text-neutral-800">
                <p className="font-bold">
                  {products.length === 0
                    ? "No Active FD Products Found"
                    : "No Registered Members Found"}
                </p>
                <p className="text-xs text-neutral-600">
                  {products.length === 0
                    ? "Create or activate an FD product first so its interest rate, tenure, and penalty rules can be applied."
                    : "Onboard a member first before booking a Fixed Deposit."}
                </p>
                <div className="flex gap-2 pt-1">
                  {products.length === 0 && (
                    <Link href="/deposits/products">
                      <Button size="sm">Manage FD Products</Button>
                    </Link>
                  )}
                  {customers.length === 0 && (
                    <Link href="/customers/add">
                      <Button size="sm" variant="outline">Onboard Member</Button>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </Card>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <Card className="rounded-2xl space-y-5 border-t-4 border-t-violet-500">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label={t("deposits.addMemberLabel", "Member *")}
                  searchable
                  value={form.memberId}
                  onChange={(e) => setForm({ ...form, memberId: e.target.value })}
                  options={customers.map((c) => ({
                    label: `${c.fullName} (${c.memberId})`,
                    value: c.memberId,
                  }))}
                />
                <Select
                  label={t("deposits.addSchemeLabel", "FD Product / Scheme *")}
                  value={selectedProduct?.id || ""}
                  onChange={(e) => handleProductChange(e.target.value)}
                  options={products.map((p) => ({
                    label: `${p.name} — ${p.interestRatePA}% P.A. (${p.tenureMonths}m)`,
                    value: p.id,
                  }))}
                />
              </div>

              {selectedProduct && (
                <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-4 space-y-2 text-xs text-violet-950">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-violet-900">
                      Inherited Terms: {selectedProduct.name} ({selectedProduct.code})
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-900 bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Premature Closure: {selectedProduct.prematurePayoutPercent}% Earned Interest Paid / {selectedProduct.prematurePenaltyPercent}% Penalty
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-5 text-violet-800">
                    <span><strong>Rate:</strong> {selectedProduct.interestRatePA}% P.A.</span>
                    <span><strong>Tenure:</strong> {selectedProduct.tenureMonths} Months</span>
                    <span>
                      <strong>Allowed Principal:</strong> {formatINR(selectedProduct.minAmount)} –{" "}
                      {selectedProduct.maxAmount !== null ? formatINR(selectedProduct.maxAmount) : "No Upper Limit"}
                    </span>
                    <span><strong>Payout Mode:</strong> {selectedProduct.payoutMode}</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Input
                  label={t("deposits.addDepositAmount", "Deposit Amount (₹) *")}
                  type="number"
                  min={selectedProduct?.minAmount || 1}
                  max={selectedProduct?.maxAmount ?? undefined}
                  step={form.paymentMode === "Cash" ? 1 : "0.01"}
                  value={form.principal}
                  onChange={(e) => setForm({ ...form, principal: e.target.value })}
                  required
                />
                <Input
                  label={t("deposits.addTenureMonths", "Tenure (Months)")}
                  value={selectedProduct ? `${selectedProduct.tenureMonths} Months` : "—"}
                  disabled
                  helperText="Locked by selected product"
                />
                <Input
                  label={t("deposits.addInterestRatePa", "Interest Rate (% P.A.)")}
                  value={selectedProduct ? `${selectedProduct.interestRatePA}% P.A.` : "—"}
                  disabled
                  helperText="Locked by selected product"
                />
                <Select
                  label={t("deposits.addPayoutModeLabel", "Interest Payout Mode")}
                  value={form.payoutFrequency}
                  onChange={(e) =>
                    setForm({ ...form, payoutFrequency: e.target.value as "maturity" | "monthly" })
                  }
                  options={payoutOptions}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label={t("deposits.addPaymentModeLabel", "Branch Receipt / Payment Mode *")}
                  value={form.paymentMode}
                  onChange={(e) => setForm({ ...form, paymentMode: e.target.value as PaymentMode })}
                  options={[
                    { label: "Cash (Branch Counter)", value: "Cash" },
                    { label: "UPI", value: "UPI" },
                    { label: "Bank Transfer (NEFT / IMPS / RTGS)", value: "Bank Transfer" },
                  ]}
                />
                <Input
                  label={t("deposits.addNomineeLabel", "Nominee Name")}
                  placeholder={t("deposits.addNomineePh", "Optional nominee full name")}
                  value={form.nominee}
                  onChange={(e) => setForm({ ...form, nominee: e.target.value })}
                />
              </div>

              {selectedProduct && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4">
                  <div>
                    <p className="text-[11px] font-semibold text-neutral-500">
                      {t("deposits.addPrincipalAmount", "Principal Amount")}
                    </p>
                    <p className="text-base font-extrabold text-neutral-900 mt-0.5">
                      {formatINR(principalNum)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-neutral-500">
                      {t("deposits.addExpectedInterest", "Expected Total Interest")}
                    </p>
                    <p className="text-base font-extrabold text-primary-700 mt-0.5">
                      {formatINR(expectedInterest)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-neutral-500">
                      {t("deposits.addMaturityValue", "Maturity Value")}
                    </p>
                    <p className="text-base font-extrabold text-emerald-700 mt-0.5">
                      {formatINR(maturityAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-neutral-500">
                      {t("deposits.addMaturityDate", "Maturity Date")}
                    </p>
                    <p className="text-base font-bold text-neutral-900 mt-0.5">
                      {estimatedMaturityDate}
                    </p>
                  </div>
                </div>
              )}

              <PaymentModeDetailsInput
                mode={form.paymentMode}
                value={paymentDetails}
                onChange={setPaymentDetails}
                cashDenominations={cashDenominations}
                onCashDenominationsChange={setCashDenominations}
                targetAmount={principalNum}
                direction="in"
              />

              <div className="flex justify-end gap-3 pt-4 border-t border-border-light">
                <Button type="button" variant="outline" onClick={() => router.push("/deposits")}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    !form.memberId ||
                    !selectedProduct ||
                    principalNum <= 0 ||
                    !isPaymentModeValid(form.paymentMode, paymentDetails, cashDenominations, principalNum)
                  }
                  icon={<CheckCircle2 className="h-4 w-4" />}
                >
                  {isSubmitting ? "Booking FD..." : "Book Fixed Deposit"}
                </Button>
              </div>
            </Card>
          </form>
        )}
        <TransactionSuccessAnimation
          isOpen={Boolean(successAnim)}
          title={successAnim?.title || ""}
          amount={successAnim?.amount}
          subtitle={successAnim?.subtitle}
          onClose={() => {
            setSuccessAnim(null);
            router.push("/deposits");
          }}
        />
      </div>
    </DashboardLayout>
  );
}
