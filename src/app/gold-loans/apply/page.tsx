"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Coins, Info } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, Button, Card, Input, Select, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  mapMemberToCustomer,
  tarkaApi,
  type BackendGoldLoanConfig,
  type BackendGoldLoanQuote,
} from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { CustomerRecord } from "@/types";

export default function ApplyGoldLoanPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [config, setConfig] = useState<BackendGoldLoanConfig | null>(null);
  const [liveQuote, setLiveQuote] = useState<BackendGoldLoanQuote | null>(null);
  const [rates, setRates] = useState({
    rate24KPerGram: 0,
    rate22KPerGram: 0,
    rate18KPerGram: 0,
    updatedAt: "—",
    source: "Tarka Backend Config",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    memberId: "",
    ornamentSummary: "",
    grossWeightGrams: "",
    purity: "22K" as "24K" | "22K" | "20K" | "18K",
    requestedAmount: "",
    tenureMonths: "12",
  });

  useEffect(() => {
    if (!isBackendSession) return;
    let cancelled = false;
    Promise.all([tarkaApi.getMembers(), tarkaApi.getGoldLoanConfig()])
      .then(([memberRows, cfg]) => {
        if (cancelled) return;
        const mapped = memberRows.map(mapMemberToCustomer);
        setCustomers(mapped);
        if (mapped.length > 0) {
          setForm((prev) => ({
            ...prev,
            memberId: prev.memberId || mapped[0].memberId,
          }));
        }
        if (cfg) {
          setConfig(cfg);
          if (cfg.rates_by_purity) {
            setRates({
              rate24KPerGram: cfg.rates_by_purity["24K"],
              rate22KPerGram: cfg.rates_by_purity["22K"],
              rate18KPerGram: cfg.rates_by_purity["18K"],
              updatedAt: "Live Backend Config",
              source: "Tarka Backend Config",
            });
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load gold loan configuration",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const maxLtvPercent = config ? Math.round(config.max_ltv_ratio * 100) : 75;
  const baseMonthlyRate = config ? config.base_monthly_rate : 2.0;
  const interestRatePA = (baseMonthlyRate * 12).toFixed(2);
  const minPrincipalPayment = config ? config.min_principal_payment : 500;
  const processingFeePercent = config ? config.processing_fee_percent : 0.5;

  const weightNum = Number(form.grossWeightGrams) || 0;
  const requestedNum = Number(form.requestedAmount) || 0;

  useEffect(() => {
    if (!isBackendSession || weightNum < 1) {
      setLiveQuote(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      tarkaApi
        .getGoldLoanQuote({
          purity: form.purity,
          weight_grams: weightNum,
          requested_amount: requestedNum > 0 ? requestedNum : undefined,
        })
        .then((q) => {
          if (!cancelled) setLiveQuote(q);
        })
        .catch(() => {
          if (!cancelled) setLiveQuote(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isBackendSession, form.purity, weightNum, requestedNum]);

  const rateForPurity =
    liveQuote?.rate_per_gram ??
    (form.purity === "24K"
      ? rates.rate24KPerGram
      : form.purity === "18K"
      ? rates.rate18KPerGram
      : form.purity === "20K"
      ? Math.round((rates.rate24KPerGram * 20) / 24)
      : rates.rate22KPerGram);
  const estimatedMarketValue = liveQuote?.market_value ?? Math.round(weightNum * rateForPurity);
  const maxEligibleAmount =
    liveQuote?.max_eligible_amount ?? Math.round(estimatedMarketValue * (maxLtvPercent / 100));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!form.memberId || !form.ornamentSummary.trim() || weightNum < 1 || !form.requestedAmount) {
      addToast({ type: "error", message: "Please fill all required gold loan details" });
      return;
    }

    if (isBackendSession) {
      setIsSubmitting(true);
      try {
        const created = await tarkaApi.applyGoldLoan({
          member_id: form.memberId,
          ornament_type: form.ornamentSummary.trim(),
          purity: form.purity,
          weight_grams: weightNum,
          requested_amount: Number(form.requestedAmount),
        });
        addToast({
          type: "success",
          message: `Gold Loan ${created.loan_number} submitted for review`,
        });
        router.push(`/gold-loans/${created.id}`);
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to submit gold loan application",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    addToast({ type: "success", message: "Gold Loan application UI submitted" });
    router.push("/gold-loans");
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("goldLoans.title", "Gold Loans"), href: "/gold-loans" },
                { label: t("goldLoanApply.breadcrumb", "Apply Gold Loan") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("goldLoanApply.title", "Gold Loan Application")}</h1>
            <p className="text-sm text-blue-100">
              {t("goldLoanApply.subtitle", "Appraise pledged gold ornaments, compute max LTV eligibility, and submit for approval.")}
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center">
            <Coins className="h-5 w-5 text-amber-300" />
          </div>
        </div>

        <Card className="rounded-2xl bg-linear-to-r from-amber-50 via-orange-50/40 to-white border-amber-200 flex items-start gap-3">
          <Info className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-neutral-800 space-y-1">
            <p className="font-bold text-amber-900">TARKA Flexible Gold Loan Rules &amp; Live Rate</p>
            <p>
              • Base Interest: {baseMonthlyRate}%/month ({interestRatePA}% P.A.) • Principal repayment minimum:{" "}
              {formatINR(minPrincipalPayment)} • Max Loan-to-Value (LTV): {maxLtvPercent}% • Processing Fee:{" "}
              {processingFeePercent}%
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
                options={customers.map((c) => ({
                  label: `${c.fullName} (${c.memberId})`,
                  value: c.memberId,
                }))}
              />
              <Input
                label="Ornament Description *"
                placeholder="e.g. 2 Gold Bangles"
                value={form.ornamentSummary}
                onChange={(e) => setForm({ ...form, ornamentSummary: e.target.value })}
                required
              />
              <Input
                label="Gross Weight (grams) *"
                type="number"
                step="0.1"
                min="1"
                placeholder="e.g. 25.5"
                value={form.grossWeightGrams}
                onChange={(e) => setForm({ ...form, grossWeightGrams: e.target.value })}
                required
              />
              <Select
                label="Gold Purity *"
                value={form.purity}
                onChange={(e) =>
                  setForm({ ...form, purity: e.target.value as "24K" | "22K" | "20K" | "18K" })
                }
                options={[
                  { label: "22K (Standard)", value: "22K" },
                  { label: "24K (999)", value: "24K" },
                  { label: "20K", value: "20K" },
                  { label: "18K", value: "18K" },
                ]}
              />
              <Input
                label="Requested Loan Amount (₹) *"
                type="number"
                min="1000"
                placeholder="e.g. 150000"
                value={form.requestedAmount}
                onChange={(e) => setForm({ ...form, requestedAmount: e.target.value })}
                helperText={
                  weightNum > 0
                    ? `Estimated Market Value: ${formatINR(estimatedMarketValue)} • Max Eligible (${maxLtvPercent}% LTV): ${formatINR(maxEligibleAmount)}`
                    : "Enter ornament weight to preview max eligible LTV amount"
                }
                required
              />
              <Input
                label="Interest Rate (% P.A.)"
                value={`${interestRatePA}% (${baseMonthlyRate}% / month)`}
                disabled
                helperText="Configured via Gold Loan Config"
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border-light">
              <Button type="button" variant="outline" onClick={() => router.push("/gold-loans")}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} icon={<CheckCircle2 className="h-4 w-4" />}>
                {isSubmitting ? "Submitting..." : "Submit Gold Loan Application"}
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
