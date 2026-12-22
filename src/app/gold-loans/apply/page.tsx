"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, Coins, Info, Plus, Trash2, UploadCloud } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, Button, Card, Input, PageLoader, Select, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  mapMemberToCustomer,
  tarkaApi,
  type BackendGoldLoanConfig,
} from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { CustomerRecord } from "@/types";

type GoldPurity = "22K" | "20K" | "18K";

interface OrnamentDraft {
  id: string;
  ornamentType: string;
  purity: GoldPurity;
  grossWeightGrams: string;
  netWeightGrams: string;
  photoFile: File | null;
  photoPreview: string | null;
}

const createEmptyOrnament = (): OrnamentDraft => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  ornamentType: "",
  purity: "22K",
  grossWeightGrams: "",
  netWeightGrams: "",
  photoFile: null,
  photoPreview: null,
});

export default function ApplyGoldLoanPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [config, setConfig] = useState<BackendGoldLoanConfig | null>(null);
  const [rates, setRates] = useState({
    rate22KPerGram: 0,
    rate20KPerGram: 0,
    rate18KPerGram: 0,
    updatedAt: "—",
    source: "Tarka Backend Config",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [ornaments, setOrnaments] = useState<OrnamentDraft[]>([createEmptyOrnament()]);
  const [form, setForm] = useState({
    memberId: "",
    requestedAmount: "",
    baseMonthlyRate: "",
    processingFee: "",
    visitDate: "",
    visitSlot: "",
  });

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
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
          setForm((prev) => ({
            ...prev,
            baseMonthlyRate: prev.baseMonthlyRate || String(cfg.base_monthly_rate ?? 2),
          }));
          if (cfg.rates_by_purity) {
            setRates({
              rate22KPerGram: cfg.rates_by_purity["22K"],
              rate20KPerGram: cfg.rates_by_purity["20K"],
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
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const maxLtvPercent = config ? Math.round(config.max_ltv_ratio * 100) : 100;
  const baseMonthlyRate = config ? config.base_monthly_rate : 2.0;
  const interestRatePA = (baseMonthlyRate * 12).toFixed(2);
  const minPrincipalPayment = config ? config.min_principal_payment : 500;
  const processingFeePercent = config ? config.processing_fee_percent : 0.5;

  const getRateForPurity = (purity: GoldPurity): number => {
    if (config?.rates_by_purity?.[purity]) return config.rates_by_purity[purity];
    if (purity === "18K") return rates.rate18KPerGram;
    if (purity === "20K") return rates.rate20KPerGram;
    return rates.rate22KPerGram;
  };

  const totals = useMemo(() => {
    let totalGross = 0;
    let totalNet = 0;
    let totalMarketValue = 0;

    for (const o of ornaments) {
      const net = Number(o.netWeightGrams || o.grossWeightGrams) || 0;
      const gross = Number(o.grossWeightGrams) || net;
      totalGross += gross;
      totalNet += net;
      totalMarketValue += Math.round(net * getRateForPurity(o.purity));
    }

    return {
      totalGross: Math.round(totalGross * 100) / 100,
      totalNet: Math.round(totalNet * 100) / 100,
      estimatedMarketValue: totalMarketValue,
      maxEligibleAmount: Math.round(totalMarketValue * (maxLtvPercent / 100)),
    };
  }, [ornaments, config, rates, maxLtvPercent]);

  const requestedNum = Number(form.requestedAmount) || 0;

  const updateOrnament = (id: string, patch: Partial<OrnamentDraft>) => {
    setOrnaments((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!form.memberId || !form.requestedAmount || ornaments.length === 0) {
      addToast({ type: "error", message: "Please select member, ornaments, and requested amount" });
      return;
    }

    for (let i = 0; i < ornaments.length; i += 1) {
      const o = ornaments[i];
      const net = Number(o.netWeightGrams || o.grossWeightGrams) || 0;
      const gross = Number(o.grossWeightGrams) || net;
      if (!o.ornamentType.trim()) {
        addToast({ type: "error", message: `Ornament #${i + 1}: enter ornament description` });
        return;
      }
      if (net <= 0) {
        addToast({ type: "error", message: `Ornament #${i + 1}: net weight must be greater than 0` });
        return;
      }
      if (gross < net) {
        addToast({ type: "error", message: `Ornament #${i + 1}: net weight cannot exceed gross weight` });
        return;
      }
    }

    if (totals.totalNet < 1) {
      addToast({ type: "error", message: "Total net weight must be at least 1 gram" });
      return;
    }

    if (isBackendSession) {
      setIsSubmitting(true);
      try {
        const fd = new FormData();
        fd.append("member_id", form.memberId);
        fd.append(
          "ornament_type",
          ornaments.map((o) => o.ornamentType.trim()).join(", ").slice(0, 50)
        );
        fd.append("purity", ornaments[0].purity);
        fd.append("weight_grams", String(totals.totalNet));
        fd.append("net_weight_grams", String(totals.totalNet));
        fd.append("gross_weight_grams", String(totals.totalGross));
        fd.append("requested_amount", String(Number(form.requestedAmount)));

        let photoIdx = 0;
        const ornamentsPayload = ornaments.map((o) => {
          const net = Number(o.netWeightGrams || o.grossWeightGrams) || 0;
          const gross = Number(o.grossWeightGrams) || net;
          let assignedPhotoIdx: number | null = null;
          if (o.photoFile) {
            fd.append("ornament_photos", o.photoFile);
            assignedPhotoIdx = photoIdx;
            photoIdx += 1;
          }
          return {
            ornament_type: o.ornamentType.trim(),
            purity: o.purity,
            gross_weight_grams: gross,
            net_weight_grams: net,
            photo_index: assignedPhotoIdx,
          };
        });
        fd.append("ornaments", JSON.stringify(ornamentsPayload));

        if (form.baseMonthlyRate && Number(form.baseMonthlyRate) > 0) {
          fd.append("base_monthly_rate", String(Number(form.baseMonthlyRate)));
        }
        if (form.processingFee !== "" && Number(form.processingFee) >= 0) {
          fd.append("processing_fee", String(Math.round(Number(form.processingFee))));
        }
        if (form.visitDate.trim()) {
          fd.append("visit_date", form.visitDate.trim());
        }
        if (form.visitSlot.trim()) {
          fd.append("visit_slot", form.visitSlot.trim());
        }

        const created = await tarkaApi.applyGoldLoan(fd);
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

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Gold Loan Application..." />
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
                { label: t("goldLoans.title", "Gold Loans"), href: "/gold-loans" },
                { label: t("goldLoanApply.breadcrumb", "Apply Gold Loan") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">
              {t("goldLoanApply.title", "Gold Loan Application")}
            </h1>
            <p className="text-sm text-blue-100">
              {t(
                "goldLoanApply.subtitle",
                "Appraise pledged gold ornaments, compute max LTV eligibility, and submit for approval."
              )}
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
              • Current Gold Rate: 22K {formatINR(rates.rate22KPerGram)}/g | 20K {formatINR(rates.rate20KPerGram)}/g |
              18K {formatINR(rates.rate18KPerGram)}/g
            </p>
          </div>
        </Card>

        <form onSubmit={handleSubmit}>
          <Card className="rounded-2xl space-y-5 border-t-4 border-t-amber-500">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label={t("goldLoans.applyMember", "Member *")}
                searchable
                value={form.memberId}
                onChange={(e) => setForm({ ...form, memberId: e.target.value })}
                options={customers.map((c) => ({
                  label: `${c.fullName} (${c.memberId})`,
                  value: c.memberId,
                }))}
              />
              <Input
                label={t("goldLoans.applyRequestedAmount", "Requested Loan Amount (₹) *")}
                type="number"
                min="1000"
                placeholder="e.g. 150000"
                value={form.requestedAmount}
                onChange={(e) => {
                  const val = e.target.value;
                  const amt = Number(val) || 0;
                  const defaultFee = amt > 0 ? Math.round(amt * (processingFeePercent / 100)) : 0;
                  setForm((prev) => ({
                    ...prev,
                    requestedAmount: val,
                    processingFee: amt > 0 ? String(defaultFee) : "",
                  }));
                }}
                helperText={
                  totals.totalNet > 0
                    ? `Total Market Value: ${formatINR(totals.estimatedMarketValue)} • Max Eligible (${maxLtvPercent}% LTV): ${formatINR(totals.maxEligibleAmount)}`
                    : "Add ornaments below to preview max eligible LTV amount"
                }
                required
              />
            </div>

            {/* Multi-Ornament Entry Table */}
            <div className="rounded-2xl border border-amber-200/90 bg-amber-50/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-neutral-900">
                    {t("goldLoans.applyOrnamentsTitle", "Pledged Gold Ornaments")} ({ornaments.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {t(
                      "goldLoans.applyOrnamentsSub",
                      "Add each ornament with its purity, gross weight, net weight, and photo"
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-white border-amber-300 text-amber-900 hover:bg-amber-50"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setOrnaments((prev) => [...prev, createEmptyOrnament()])}
                >
                  {t("goldLoans.applyAddOrnament", "Add Ornament")}
                </Button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-190 text-left text-xs">
                  <thead>
                    <tr className="border-b border-amber-200/80 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">{t("goldLoans.applyOrnamentDesc", "Ornament Description *")}</th>
                      <th className="py-2 pr-2 w-28">{t("goldLoans.applyPurity", "Purity *")}</th>
                      <th className="py-2 pr-2 w-28">{t("goldLoans.applyGrossWt", "Gross Wt (g) *")}</th>
                      <th className="py-2 pr-2 w-28">{t("goldLoans.applyNetWt", "Net Wt (g) *")}</th>
                      <th className="py-2 pr-2 w-44">{t("goldLoans.applyGoldPhoto", "Gold Photo")}</th>
                      <th className="py-2 text-right w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100">
                    {ornaments.map((item, idx) => (
                      <tr key={item.id} className="align-middle">
                        <td className="py-2.5 pr-2 font-bold text-neutral-500">#{idx + 1}</td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="text"
                            placeholder="e.g. 2 Gold Bangles"
                            value={item.ornamentType}
                            onChange={(e) =>
                              updateOrnament(item.id, { ornamentType: e.target.value })
                            }
                            className="h-9 w-full rounded-lg border border-border bg-white px-2.5 text-xs font-medium text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            required
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <select
                            aria-label={`Ornament ${idx + 1} purity`}
                            value={item.purity}
                            onChange={(e) =>
                              updateOrnament(item.id, { purity: e.target.value as GoldPurity })
                            }
                            className="h-9 w-full rounded-lg border border-border bg-white px-2 text-xs font-semibold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                          >
                            <option value="22K">22K</option>
                            <option value="20K">20K</option>
                            <option value="18K">18K</option>
                          </select>
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.1"
                            placeholder="25.5"
                            value={item.grossWeightGrams}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateOrnament(item.id, {
                                grossWeightGrams: val,
                                netWeightGrams:
                                  item.netWeightGrams === "" ||
                                  item.netWeightGrams === item.grossWeightGrams
                                    ? val
                                    : item.netWeightGrams,
                              });
                            }}
                            className="h-9 w-full rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                            required
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.1"
                            placeholder="24.0"
                            value={item.netWeightGrams}
                            onChange={(e) =>
                              updateOrnament(item.id, { netWeightGrams: e.target.value })
                            }
                            className="h-9 w-full rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                            required
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <div className="flex items-center gap-2">
                            {item.photoPreview && (
                              <img
                                src={item.photoPreview}
                                alt={`Ornament ${idx + 1}`}
                                className="w-9 h-9 rounded-lg object-cover border border-amber-200 bg-white shrink-0"
                              />
                            )}
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-50 cursor-pointer whitespace-nowrap">
                              <UploadCloud className="h-3.5 w-3.5" />
                              <span>{item.photoFile ? "Change" : "Upload"}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/jpg"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0] || null;
                                  updateOrnament(item.id, {
                                    photoFile: file,
                                    photoPreview: file ? URL.createObjectURL(file) : null,
                                  });
                                }}
                              />
                            </label>
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          {ornaments.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove ornament ${idx + 1}`}
                              onClick={() =>
                                setOrnaments((prev) => prev.filter((o) => o.id !== item.id))
                              }
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Total Gross: <strong>{totals.totalGross} g</strong>
                  </span>
                  <span>
                    Total Net: <strong className="text-amber-800">{totals.totalNet} g</strong>
                  </span>
                  <span>
                    Est. Value: <strong>{formatINR(totals.estimatedMarketValue)}</strong>
                  </span>
                </div>
                <span className="font-extrabold text-emerald-700">
                  Max Eligible ({maxLtvPercent}% LTV): {formatINR(totals.maxEligibleAmount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={t("goldLoans.applyMonthlyRate", "Monthly Interest Rate (%)")}
                type="number"
                step="0.1"
                min="0.1"
                value={form.baseMonthlyRate}
                onChange={(e) => setForm({ ...form, baseMonthlyRate: e.target.value })}
                helperText={`Default: ${baseMonthlyRate}%/mo (${interestRatePA}% P.A.) • Penalty: ${config?.overdue_monthly_rate ?? 2.5}% after ${config?.overdue_days_threshold ?? 180}d, then ${config?.second_overdue_monthly_rate ?? 3}% after ${config?.second_overdue_days_threshold ?? 365}d`}
              />
              <Input
                label={t("goldLoans.applyProcessingFee", "Processing Fee (₹)")}
                type="number"
                min="0"
                placeholder={String(Math.round(requestedNum * (processingFeePercent / 100)))}
                value={form.processingFee}
                onChange={(e) => setForm({ ...form, processingFee: e.target.value })}
                helperText={`Default: ${processingFeePercent}% of loan (editable)`}
              />
            </div>

            {/* Branch Visit & Gold Submission Schedule (Optional) */}
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-primary-800">
                <Calendar className="h-4 w-4" />
                <span>{t("goldLoans.applyVisitScheduleTitle", "Branch Visit & Gold Submission Schedule (Optional)")}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label={t("goldLoans.applyVisitDate", "Preferred Visit Date")}
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={form.visitDate}
                  onChange={(e) => setForm({ ...form, visitDate: e.target.value })}
                  helperText={t("goldLoans.applyVisitDateHelp", "Leave blank if gold is already submitted at counter")}
                />
                <Select
                  label={t("goldLoans.applyVisitSlot", "Preferred Time Slot")}
                  value={form.visitSlot}
                  onChange={(e) => setForm({ ...form, visitSlot: e.target.value })}
                  options={[
                    { label: t("goldLoans.applyVisitSlotPlaceholder", "Select time slot (optional)"), value: "" },
                    { label: "10:30 AM – 11:30 AM", value: "10:30 AM – 11:30 AM" },
                    { label: "11:30 AM – 12:30 PM", value: "11:30 AM – 12:30 PM" },
                    { label: "12:30 PM – 01:30 PM", value: "12:30 PM – 01:30 PM" },
                    { label: "02:30 PM – 03:30 PM", value: "02:30 PM – 03:30 PM" },
                    { label: "03:30 PM – 04:30 PM", value: "03:30 PM – 04:30 PM" },
                    { label: "04:30 PM – 05:30 PM", value: "04:30 PM – 05:30 PM" },
                  ]}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border-light">
              <Button type="button" variant="outline" onClick={() => router.push("/gold-loans")}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button type="submit" disabled={isSubmitting} icon={<CheckCircle2 className="h-4 w-4" />}>
                {isSubmitting
                  ? t("goldLoans.applySubmitting", "Submitting...")
                  : t("goldLoans.applySubmitBtn", "Submit Gold Loan Application")}
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
