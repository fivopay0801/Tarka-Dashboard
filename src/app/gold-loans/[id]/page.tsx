"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Banknote, Calendar, CheckCircle2, Coins, Download, FileText, Image as ImageIcon, Pencil, Percent, Plus, Send, ShieldCheck, Trash2, UploadCloud, Wallet, XCircle } from "lucide-react";
import SendLoanNoticeModal, { type NoticeTargetLoan } from "@/components/loans/SendLoanNoticeModal";
import { EmiPaymentRequestsPanel } from "@/components/loans/EmiPaymentRequestsPanel";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { TransactionSuccessAnimation } from "@/components/ui/TransactionSuccessAnimation";
import {
  Badge,
  Breadcrumbs,
  buildPaymentDetailsPayload,
  Button,
  Card,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  Input,
  isPaymentModeValid,
  Modal,
  PageLoader,
  PAYMENT_MODE_OPTIONS,
  PaymentModeDetailsInput,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapBackendGoldLoan, tarkaApi, type BackendGoldLoan, type BackendGoldLoanPayment, type BackendGoldLoanPaySummary, type GoldLoanReconciliationRecord } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import { openGoldLoanAgreementPrintPack } from "@/lib/goldLoanPrintPack";
import { exportToPdf } from "@/lib/reportExport";
import { exportGoldLoanReceiptPdf, exportGoldLoanReconciliationPdf } from "@/lib/reportExport";
import type {
  CashDenominationsPayload,
  GoldLoanPaymentChangeRequest,
  GoldLoanRecord,
  GoldLoanTopUpRecord,
  GoldLoanTopUpSummary,
  LoanNoticeRecord,
  PaymentDetailsPayload,
  PaymentMode,
} from "@/types";

interface InstallmentRow {
  installmentNo: number;
  month: string;
  dueDate: string;
  interestDue: number;
  principalPaid: number;
  totalPaid: number;
  status: "Paid" | "Due" | "Overdue" | "Upcoming";
  paymentMethod?: string;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function addMonthsIso(baseIso: string, monthOffset: number): { iso: string; monthLabel: string } {
  const [yStr, mStr, dStr] = baseIso.split("-");
  const y = Number(yStr) || 2026;
  const m = (Number(mStr) || 12) - 1;
  const d = Number(dStr) || 5;
  const dt = new Date(Date.UTC(y, m + monthOffset, d));
  const year = dt.getUTCFullYear();
  const monthIdx = dt.getUTCMonth();
  const day = String(dt.getUTCDate()).padStart(2, "0");
  const iso = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${day}`;
  return { iso, monthLabel: `${MONTH_NAMES[monthIdx]} ${year}` };
}

function buildBackendSchedule(gl: BackendGoldLoan, mapped: GoldLoanRecord): InstallmentRow[] {
  const paidRows: InstallmentRow[] = (gl.payments || [])
    .slice()
    .sort((a, b) => {
      const timeDiff =
        new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
      return timeDiff !== 0 ? timeDiff : Number(a.id || 0) - Number(b.id || 0);
    })
    .map((p, idx) => {
      const dt = p.created_at ? new Date(p.created_at) : null;
      const validDt = dt && !Number.isNaN(dt.getTime()) ? dt : null;
      return {
        installmentNo: idx + 1,
        month: validDt ? `${MONTH_NAMES[validDt.getMonth()]} ${validDt.getFullYear()}` : "—",
        dueDate: p.created_at ? String(p.created_at).slice(0, 10) : "—",
        interestDue: p.interest_paid,
        principalPaid: p.principal_paid,
        totalPaid: p.total_paid,
        status: "Paid",
        paymentMethod: p.payment_mode,
      };
    });
  const upcomingRows: InstallmentRow[] =
    mapped.status === "Active" && mapped.outstandingPrincipal > 0
      ? Array.from({ length: Math.max(1, 12 - paidRows.length) }, (_, i) => {
          const info = addMonthsIso(mapped.nextDueDate, i);
          return {
            installmentNo: paidRows.length + i + 1,
            month: info.monthLabel,
            dueDate: info.iso,
            interestDue:
              i === 0
                ? mapped.monthlyInterestDue
                : gl.single_month_interest ?? mapped.monthlyInterestDue,
            principalPaid: 0,
            totalPaid: 0,
            status: i === 0 ? "Due" : "Upcoming",
          };
        })
      : [];
  return [...paidRows, ...upcomingRows];
}

function applyTopUpCycleDate(
  mapped: GoldLoanRecord,
  topups: GoldLoanTopUpRecord[]
): GoldLoanRecord {
  const latestDisbursementDate = topups.reduce<string | null>((latest, topup) => {
    const date = topup.status === "disbursed" ? topup.disbursed_at?.slice(0, 10) : null;
    if (!date || Number.isNaN(Date.parse(date))) return latest;
    return !latest || date > latest ? date : latest;
  }, null);

  if (!latestDisbursementDate) return mapped;
  const nextDueDate = addMonthsIso(latestDisbursementDate, 1).iso;
  return nextDueDate > mapped.nextDueDate ? { ...mapped, nextDueDate } : mapped;
}

export default function GoldLoanDetailPage() {
  const params = useParams<{ id: string }>();
  const { isBackendSession, user } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [loan, setLoan] = useState<GoldLoanRecord | null>(null);
  const [rawLoan, setRawLoan] = useState<BackendGoldLoan | null>(null);
  const [minPrincipalConfig, setMinPrincipalConfig] = useState<number>(500);
  const [isLoadingLoan, setIsLoadingLoan] = useState(true);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [interestMonths, setInterestMonths] = useState<number>(0);
  const [paidByInput, setPaidByInput] = useState<string>("");
  const [successAnim, setSuccessAnim] = useState<{ title: string; amount: string; subtitle: string } | null>(null);

  const [outstandingPrincipal, setOutstandingPrincipal] = useState(0);
  const [schedule, setSchedule] = useState<InstallmentRow[]>([]);
  const [selectedRow, setSelectedRow] = useState<InstallmentRow | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<BackendGoldLoanPaySummary | null>(null);
  const [paymentMode, setPaymentMode] = useState<"only_interest" | "interest_plus_principal">("only_interest");
  const [isInterestWaiverEnabled, setIsInterestWaiverEnabled] = useState(false);
  const [interestWaiverRateInput, setInterestWaiverRateInput] = useState("2.25");
  const [interestWaiverReason, setInterestWaiverReason] = useState("");
  const [principalInput, setPrincipalInput] = useState("500");
  const [collectionMethod, setCollectionMethod] = useState<PaymentMode>("Cash");
  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );
  const [notices, setNotices] = useState<LoanNoticeRecord[]>([]);
  const [noticeTarget, setNoticeTarget] = useState<NoticeTargetLoan | null>(null);
  const [downloadingNoticeId, setDownloadingNoticeId] = useState<number | null>(null);
  const [topupSummary, setTopupSummary] = useState<GoldLoanTopUpSummary | null>(null);
  const [topups, setTopups] = useState<GoldLoanTopUpRecord[]>([]);
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [paymentRequests, setPaymentRequests] = useState<GoldLoanPaymentChangeRequest[]>([]);
  const [emiRequestTarget, setEmiRequestTarget] = useState<{
    payment: BackendGoldLoanPayment;
    type: "edit" | "delete";
  } | null>(null);
  const [emiRequestForm, setEmiRequestForm] = useState({
    interestPaid: "",
    principalPaid: "",
    paymentMode: "Cash",
    paidBy: "",
    paymentReference: "",
    reason: "",
  });
  const [emiEditPaymentDetails, setEmiEditPaymentDetails] = useState<PaymentDetailsPayload>({});
  const [emiEditCashDenominations, setEmiEditCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [isSubmittingEmiRequest, setIsSubmittingEmiRequest] = useState(false);
  const [topupAmountInput, setTopupAmountInput] = useState("");
  const [isSubmittingTopup, setIsSubmittingTopup] = useState(false);
  const [reviewingTopupId, setReviewingTopupId] = useState<number | null>(null);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isSavingTerms, setIsSavingTerms] = useState(false);
  const [isExportingReconciliation, setIsExportingReconciliation] = useState(false);
  const [reconciliationHistory, setReconciliationHistory] = useState<GoldLoanReconciliationRecord[]>([]);
  const [termsDraft, setTermsDraft] = useState({
    loanAmount: "0",
    ornamentType: "",
    purity: "22K" as "24K" | "22K" | "20K" | "18K",
    schemeName: "",
    reconciliationReason: "",
    baseMonthlyRate: "2",
    overdueMonthlyRate: "2.5",
    overdueDaysThreshold: "180",
    secondOverdueMonthlyRate: "3",
    secondOverdueDaysThreshold: "365",
    processingFee: "0",
    grossWeightGrams: "0",
    netWeightGrams: "0",
    visitDate: "",
    visitSlot: "",
  });

  useEffect(() => {
    if (!isBackendSession) {
      setLoan(null);
      setIsLoadingLoan(false);
      return;
    }
    let cancelled = false;
    setIsLoadingLoan(true);
    Promise.all([
      tarkaApi.getGoldLoanById(params.id),
      tarkaApi.getGoldLoanConfig().catch(() => null),
    ])
      .then(([gl, cfg]) => {
        if (cancelled) return;
        const minPrincipal = Number(cfg?.min_principal_payment || 500);
        setMinPrincipalConfig(minPrincipal);
        const mapped = {
          ...mapBackendGoldLoan(gl),
          minPrincipalRule: minPrincipal,
        };
        setRawLoan(gl);
        setLoan(mapped);
        setOutstandingPrincipal(mapped.outstandingPrincipal);
        setSchedule(buildBackendSchedule(gl, mapped));
        setPrincipalInput(String(minPrincipal));
        tarkaApi
          .getLoanNotices(gl.id)
          .then((rows) => {
            if (!cancelled) setNotices(rows || []);
          })
          .catch(() => {});
        if (gl.disbursement_status === "disbursed") {
          Promise.all([
            tarkaApi.getGoldLoanTopUpSummary(gl.id).catch(() => null),
            tarkaApi.getGoldLoanTopUps(gl.id).catch(() => []),
          ]).then(([summary, list]) => {
            if (cancelled) return;
            if (summary) setTopupSummary(summary);
            const loanWithTopUpCycle = applyTopUpCycleDate(mapped, list || []);
            setTopups(list || []);
            if (loanWithTopUpCycle !== mapped) {
              setLoan(loanWithTopUpCycle);
              setSchedule(buildBackendSchedule(gl, loanWithTopUpCycle));
            }
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load gold loan details",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLoan(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, params.id, addToast]);

  useEffect(() => {
    if (!isBackendSession || !rawLoan) {
      setReconciliationHistory([]);
      setPaymentRequests([]);
      return;
    }
    let cancelled = false;
    Promise.all([
      tarkaApi.getGoldLoanReconciliations(rawLoan.id).catch(() => []),
      tarkaApi.getGoldLoanPaymentRequests({ gold_loan_id: rawLoan.id }).catch(() => []),
    ]).then(([reconRows, reqRows]) => {
      if (cancelled) return;
      setReconciliationHistory(reconRows);
      setPaymentRequests(reqRows);
    });
    return () => { cancelled = true; };
  }, [isBackendSession, rawLoan?.id]);

  const refreshLoanAndRequests = async () => {
    if (!isBackendSession) return;
    try {
      const [gl, cfg] = await Promise.all([
        tarkaApi.getGoldLoanById(params.id),
        tarkaApi.getGoldLoanConfig().catch(() => null),
      ]);
      const minPrincipal = Number(cfg?.min_principal_payment || 500);
      const mapped = { ...mapBackendGoldLoan(gl), minPrincipalRule: minPrincipal };
      setRawLoan(gl);
      setLoan(mapped);
      setOutstandingPrincipal(mapped.outstandingPrincipal);
      setSchedule(buildBackendSchedule(gl, mapped));
      const [reconRows, reqRows] = await Promise.all([
        tarkaApi.getGoldLoanReconciliations(gl.id).catch(() => []),
        tarkaApi.getGoldLoanPaymentRequests({ gold_loan_id: gl.id }).catch(() => []),
      ]);
      setReconciliationHistory(reconRows);
      setPaymentRequests(reqRows);
    } catch {
      // ignore refresh error
    }
  };

  const openEmiRequestModal = (payment: BackendGoldLoanPayment, type: "edit" | "delete") => {
    setEmiRequestTarget({ payment, type });
    setEmiRequestForm({
      interestPaid: String(Math.round(Number(payment.interest_paid || 0))),
      principalPaid: String(Math.round(Number(payment.principal_paid || 0))),
      paymentMode: payment.payment_mode || "Cash",
      paidBy: payment.paid_by || "",
      paymentReference: payment.payment_reference || "",
      reason: "",
    });
  };

  const handleSubmitEmiRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emiRequestTarget || !rawLoan || isSubmittingEmiRequest) return;
    const trimmedReason = emiRequestForm.reason.trim();
    if (trimmedReason.length < 5) {
      addToast({ type: "error", message: "Please enter a clear reason (minimum 5 characters)" });
      return;
    }

    setIsSubmittingEmiRequest(true);
    try {
      const payload =
        emiRequestTarget.type === "delete"
          ? { request_type: "delete" as const, reason: trimmedReason }
          : {
              request_type: "edit" as const,
              reason: trimmedReason,
              proposed_values: {
                interest_paid: Math.max(0, Math.round(Number(emiRequestForm.interestPaid) || 0)),
                principal_paid: Math.max(0, Math.round(Number(emiRequestForm.principalPaid) || 0)),
                payment_mode: emiRequestForm.paymentMode,
                paid_by: emiRequestForm.paidBy.trim() || null,
                payment_reference:
                  (emiEditPaymentDetails as Record<string, string | undefined>).utr_number?.trim() ||
                  (emiEditPaymentDetails as Record<string, string | undefined>).upi_reference?.trim() ||
                  emiRequestForm.paymentReference.trim() ||
                  null,
                cash_denominations:
                  emiRequestForm.paymentMode === "Cash" && emiEditCashDenominations.total > 0
                    ? emiEditCashDenominations
                    : undefined,
              },
            };

      const created = await tarkaApi.createGoldLoanPaymentRequest(
        rawLoan.id,
        emiRequestTarget.payment.id,
        payload
      );
      setPaymentRequests((prev) => [created, ...prev]);
      setEmiRequestTarget(null);
      addToast({
        type: "success",
        message: `EMI ${created.request_type} request sent to Director for approval`,
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to submit EMI request",
      });
    } finally {
      setIsSubmittingEmiRequest(false);
    }
  };

  const handleReviewLoan = async (status: "active" | "rejected") => {
    if (!isBackendSession || isReviewing) return;
    setIsReviewing(true);
    try {
      const updated = await tarkaApi.reviewGoldLoan(
        params.id,
        status,
        status === "active" ? "Approved from Tarka Dashboard" : "Rejected from Tarka Dashboard"
      );
      const mapped = mapBackendGoldLoan(updated);
      setRawLoan(updated);
      setLoan(mapped);
      setOutstandingPrincipal(mapped.outstandingPrincipal);
      setSchedule(buildBackendSchedule(updated, mapped));
      addToast({
        type: status === "active" ? "success" : "info",
        message:
          status === "active"
            ? "Gold loan approved & queued for Disbursement"
            : "Gold loan rejected",
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to review gold loan",
      });
    } finally {
      setIsReviewing(false);
    }
  };

  const interestRatePA = loan?.interestRatePA ?? 24;
  const sanctionedAmount = loan?.sanctionedAmount ?? 0;
  const monthlyRatePercent = Number((interestRatePA / 12).toFixed(2));
  const appliedMonthlyRatePercent = Number(
    rawLoan?.effective_monthly_rate ??
      (rawLoan?.is_overdue
        ? rawLoan.overdue_monthly_rate
        : rawLoan?.base_monthly_rate ?? monthlyRatePercent)
  );
  const paymentEffectiveRate = Number(
    paymentSummary?.effective_monthly_rate ??
      rawLoan?.effective_monthly_rate ??
      appliedMonthlyRatePercent
  );
  const paymentBaseRate = Number(
    paymentSummary?.base_monthly_rate ?? rawLoan?.base_monthly_rate ?? monthlyRatePercent
  );
  const paymentMonthsDue = Number(paymentSummary?.months_due ?? rawLoan?.months_due ?? 0);
  const paymentOutstandingPrincipal = Number(
    paymentSummary?.outstanding_principal ?? outstandingPrincipal
  );
  const paymentCarryforward = Number(
    paymentSummary?.accrued_interest_carryforward ??
      rawLoan?.accrued_interest_carryforward ??
      0
  );
  const canApplyInterestWaiver =
    isBackendSession && ["admin", "branch_manager", "cashier"].includes(user?.role ?? "");
  const paymentIsOverdue = paymentSummary?.is_overdue ?? rawLoan?.is_overdue ?? false;
  const waiverRate = Number(interestWaiverRateInput);
  const effectiveMonthsToPay =
    paymentMonthsDue > 1 && interestMonths >= 1 && interestMonths <= paymentMonthsDue
      ? interestMonths
      : paymentMonthsDue;
  const isPartialMonths = paymentMonthsDue > 1 && effectiveMonthsToPay < paymentMonthsDue;
  const fullInterestDue = selectedRow?.interestDue ?? 0;
  const nonCycleInterestDue = Math.min(
    fullInterestDue,
    Math.round(paymentCarryforward)
  );
  const interestDueForCollection = isPartialMonths
    ? Math.round(
        nonCycleInterestDue +
          (paymentOutstandingPrincipal * paymentEffectiveRate * effectiveMonthsToPay) / 100
      )
    : fullInterestDue;
  const waivedCycleInterest =
    effectiveMonthsToPay > 0
      ? Math.round((paymentOutstandingPrincipal * waiverRate * effectiveMonthsToPay) / 100)
      : 0;
  const waivedInterestDue = Math.round(nonCycleInterestDue + waivedCycleInterest);
  const interestWaivedAmount = Math.max(0, interestDueForCollection - waivedInterestDue);
  const isWaiverRateValid =
    canApplyInterestWaiver &&
    paymentIsOverdue &&
    Number.isFinite(waiverRate) &&
    Math.abs(waiverRate * 100 - Math.round(waiverRate * 100)) < 1e-8 &&
    waiverRate >= paymentBaseRate &&
    waiverRate < paymentEffectiveRate &&
    interestWaivedAmount > 0;
  const interestAmountToCollect = isInterestWaiverEnabled
    ? waivedInterestDue
    : interestDueForCollection;
  const isWaiverFormValid =
    !isInterestWaiverEnabled || isWaiverRateValid;
  const currentMonthlyInterest = Number(
    rawLoan?.single_month_interest ??
      Math.round(outstandingPrincipal * (appliedMonthlyRatePercent / 100))
  );
  const isLoanDisbursed = rawLoan?.disbursement_status === "disbursed";
  const appliedRateLabel = rawLoan?.is_overdue ? "Overdue rate" : "Base rate";
  const nextDueRow = schedule.find((r) => r.status === "Due" || r.status === "Overdue") || null;

  const principalRepaid = Math.max(0, sanctionedAmount - outstandingPrincipal);
  const repaidPercent =
    sanctionedAmount > 0 ? Math.min(100, Math.round((principalRepaid / sanctionedAmount) * 100)) : 0;

  const closeCollectModal = () => {
    setSelectedRow(null);
    setPaymentSummary(null);
    setIsInterestWaiverEnabled(false);
    setInterestWaiverRateInput("2.25");
    setInterestWaiverReason("");
  };

  const openCollectModal = async (row: InstallmentRow) => {
    const initialMode = row.interestDue > 0 ? "only_interest" : "interest_plus_principal";
    setSelectedRow(row);
    setPaymentSummary(null);
    setIsInterestWaiverEnabled(false);
    setInterestWaiverRateInput("2.25");
    setInterestWaiverReason("");
    setPaymentMode(initialMode);
    setPrincipalInput(String(Math.min(loan?.minPrincipalRule || 500, outstandingPrincipal || 500)));
    setCollectionMethod("Cash");
    if (isBackendSession) {
      try {
        const summary = await tarkaApi.getGoldLoanPaySummary(params.id);
        setPaymentSummary(summary);
        const liveInterest = Number(summary.interest_due ?? row.interestDue);
        setSelectedRow((prev) =>
          prev
            ? {
                ...prev,
                interestDue: liveInterest,
              }
            : prev
        );
        const assignedAmt = Number(rawLoan?.assigned_collection_amount || 0);
        if (assignedAmt > 0) {
          if (assignedAmt > liveInterest) {
            const partPrincipal = Math.min(
              Math.round(assignedAmt - liveInterest),
              Number(summary.outstanding_principal || outstandingPrincipal || 0)
            );
            setPaymentMode("interest_plus_principal");
            setPrincipalInput(String(Math.max(0, partPrincipal)));
          } else {
            setPaymentMode("only_interest");
          }
        } else {
          setPaymentMode(liveInterest > 0 ? "only_interest" : "interest_plus_principal");
          setPrincipalInput(
            String(
              Math.min(
                Number(summary.min_principal_payment || loan?.minPrincipalRule || 500),
                Number(summary.outstanding_principal || outstandingPrincipal || 500)
              )
            )
          );
        }
        setLoan((prev) =>
          prev
            ? {
                ...prev,
                minPrincipalRule: Number(summary.min_principal_payment || prev.minPrincipalRule),
                disbursementStatus: summary.disbursement_status,
              }
            : prev
        );
      } catch {
        // Keep existing schedule values if summary call fails
      }
    }
  };

  const handleDownloadLoanHistory = async () => {
    if (!loan) return;
    const rows = (rawLoan?.payments || []).map((p) => ({
      receiptId: p.receipt_id,
      paymentDate: formatDateIN(p.created_at),
      interestPaid: formatINR(Number(p.interest_paid || 0)),
      interestWaived: Number(p.interest_waived_amount || 0) > 0 ? formatINR(Number(p.interest_waived_amount)) : "—",
      principalPaid: formatINR(Number(p.principal_paid || 0)),
      totalPaid: formatINR(Number(p.total_paid || 0)),
      mode: p.payment_mode || "—",
    }));
    await exportToPdf(
      `${loan.loanNo}-repayment-history`,
      `Repayment History — ${loan.loanNo} (${loan.memberName})`,
      [
        { header: "Receipt ID", key: "receiptId" },
        { header: "Payment Date", key: "paymentDate" },
        { header: "Interest Paid", key: "interestPaid" },
        { header: "Interest Waived", key: "interestWaived" },
        { header: "Principal Paid", key: "principalPaid" },
        { header: "Total Paid", key: "totalPaid" },
        { header: "Mode", key: "mode" },
      ],
      rows
    );
  };

  const handleDownloadReceipt = async (payment: BackendGoldLoanPayment) => {
    if (!rawLoan) return;
    setDownloadingReceiptId(payment.receipt_id);
    try {
      await exportGoldLoanReceiptPdf(rawLoan, payment);
      addToast({
        type: "success",
        message: `Downloaded receipt ${payment.receipt_id}`,
      });
    } catch (error) {
      addToast({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to download receipt PDF",
      });
    } finally {
      setDownloadingReceiptId(null);
    }
  };

  const handleRecordEmi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow || !loan || isPaying) return;

    if (!isWaiverFormValid) {
      addToast({
        type: "error",
        message: "Enter a valid waiver rate",
      });
      return;
    }

    const minPrincipal = loan.minPrincipalRule || 500;
    let principalAmount = 0;

    if (paymentMode === "interest_plus_principal") {
      principalAmount = Number(principalInput) || 0;
      const minAllowed = Math.min(minPrincipal, outstandingPrincipal);
      if (principalAmount < minAllowed) {
        addToast({
          type: "error",
          message: `Minimum principal repayment is ${formatINR(minAllowed)}`,
        });
        return;
      }
      if (principalAmount > outstandingPrincipal) {
        addToast({
          type: "error",
          message: `Principal payment cannot exceed outstanding ${formatINR(outstandingPrincipal)}`,
        });
        return;
      }
    }

    const totalCollected = interestAmountToCollect + principalAmount;

    if (isBackendSession) {
      if (!isPaymentModeValid(collectionMethod, paymentDetails, cashDenominations, totalCollected)) {
        addToast({
          type: "error",
          message:
            collectionMethod === "Cash"
              ? `Cash denominations total (${formatINR(cashDenominations.total)}) must match payable amount (${formatINR(totalCollected)})`
              : `Please complete all required ${collectionMethod} payment details`,
        });
        return;
      }
      setIsPaying(true);
      try {
        const res = await tarkaApi.payGoldLoan(params.id, {
          amount: totalCollected,
          payment_mode: collectionMethod,
          cash_denominations: collectionMethod === "Cash" ? cashDenominations : undefined,
          payment_details: buildPaymentDetailsPayload(collectionMethod, paymentDetails),
          interest_waiver_rate: isInterestWaiverEnabled ? waiverRate : undefined,
          interest_waiver_reason: isInterestWaiverEnabled
            ? interestWaiverReason.trim()
            : undefined,
          interest_months: isPartialMonths ? effectiveMonthsToPay : undefined,
          paid_by: paidByInput.trim() || null,
        });
        const mapped = mapBackendGoldLoan(res.loan);
        setRawLoan(res.loan);
        setLoan(mapped);
        setOutstandingPrincipal(mapped.outstandingPrincipal);
        setSchedule(buildBackendSchedule(res.loan, mapped));
        setCashDenominations(createEmptyDenominations());
        setPaymentDetails(createEmptyPaymentDetails());
        closeCollectModal();
        setSuccessAnim({
          title: "Payment Recorded",
          amount: formatINR(res.payment.total_paid),
          subtitle: `Receipt ${res.payment.receipt_id} • ${res.payment.payment_mode}`,
        });
        addToast({
          type: "success",
          message: `Receipt ${res.payment.receipt_id}: collected ${formatINR(res.payment.total_paid)} (${res.payment.payment_mode})${Number(res.payment.interest_waived_amount || 0) > 0 ? ` • Interest waiver ${formatINR(Number(res.payment.interest_waived_amount))}` : ""}`,
        });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to record gold loan payment",
        });
      } finally {
        setIsPaying(false);
      }
      return;
    }

    const nextOutstanding = Math.max(0, outstandingPrincipal - principalAmount);
    const nextMonthlyInterest = Math.round(nextOutstanding * (loan.interestRatePA / 12 / 100));

    let promotedNextDue = false;
    const nextSchedule: InstallmentRow[] = schedule.map((row) => {
      if (row.installmentNo === selectedRow.installmentNo) {
        return {
          ...row,
          principalPaid: principalAmount,
          totalPaid: totalCollected,
          status: "Paid",
          paymentMethod: collectionMethod,
        };
      }
      if (row.status === "Upcoming" && !promotedNextDue && nextOutstanding > 0) {
        promotedNextDue = true;
        return {
          ...row,
          interestDue: nextMonthlyInterest,
          status: "Due",
        };
      }
      if (row.status !== "Paid") {
        return {
          ...row,
          interestDue: nextMonthlyInterest,
        };
      }
      return row;
    });

    setOutstandingPrincipal(nextOutstanding);
    setSchedule(nextSchedule);
    closeCollectModal();
    addToast({
      type: "success",
      message: `${selectedRow.month} payment collected: ${formatINR(totalCollected)} (${collectionMethod})`,
    });
  };

  const columns: TableColumn<InstallmentRow>[] = [
    {
      key: "installmentNo",
      header: "#",
      render: (v) => <span className="font-mono text-xs font-bold text-neutral-500">#{String(v)}</span>,
    },
    {
      key: "month",
      header: "Month",
      render: (v) => <span className="font-bold text-neutral-900">{String(v)}</span>,
    },
    { key: "dueDate", header: "Due Date", render: (v) => formatDateIN(String(v)) },
    {
      key: "interestDue",
      header: "Monthly Interest",
      render: (v) => <span className="font-semibold text-amber-700">{formatINR(Number(v))}</span>,
    },
    {
      key: "principalPaid",
      header: "Principal Paid",
      render: (v) => (
        <span className={Number(v) > 0 ? "font-bold text-emerald-700" : "text-neutral-500"}>
          {formatINR(Number(v))}
        </span>
      ),
    },
    {
      key: "totalPaid",
      header: "Total Collected",
      render: (v, row) =>
        row.status === "Paid" ? (
          <span className="font-extrabold text-neutral-900">{formatINR(Number(v))}</span>
        ) : (
          <span className="text-xs text-neutral-400">—</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <Badge
          dot
          variant={
            v === "Paid" ? "success" : v === "Overdue" ? "error" : v === "Due" ? "warning" : "neutral"
          }
        >
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "paymentMethod",
      header: "Action",
      render: (_, row) => {
        if (row.status === "Paid") {
          return (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {row.paymentMethod || "Collected"}
            </span>
          );
        }
        if (row.status === "Due" || row.status === "Overdue") {
          if (loan?.status === "Active" && loan?.disbursementStatus !== "disbursed") {
            return (
              <Link
                href="/disbursements"
                className="text-xs font-bold text-amber-700 hover:underline"
              >
                Disburse First →
              </Link>
            );
          }
          return (
            <Button
              size="sm"
              variant={row.status === "Overdue" ? "danger" : "primary"}
              icon={<Banknote className="h-3.5 w-3.5" />}
              onClick={() => openCollectModal(row)}
            >
              Collect
            </Button>
          );
        }
        return <span className="text-xs font-medium text-neutral-400">Upcoming</span>;
      },
    },
  ];

  const paidCount = schedule.filter((r) => r.status === "Paid").length;
  const latestPayment = (rawLoan?.payments || [])
    .slice()
    .sort((a, b) => {
      const timeDiff = new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      return timeDiff !== 0 ? timeDiff : Number(b.id || 0) - Number(a.id || 0);
    })[0] || null;

  if (isLoadingLoan) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Gold Loan Details..." />
      </DashboardLayout>
    );
  }

  if (!loan) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Link
            href="/gold-loans"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Gold Loans
          </Link>
          <Card className="rounded-2xl p-8 text-center text-sm text-neutral-600">
            Gold loan record not found.
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  const kpis = [
    {
      label: "Sanctioned Loan",
      value: formatINR(loan.sanctionedAmount),
      sub: `Pledged: ${loan.grossWeightGrams}g (${loan.purity})`,
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Coins className="h-4 w-4" />,
    },
    {
      label: "Outstanding Principal",
      value: formatINR(outstandingPrincipal),
      sub: `Repaid so far: ${formatINR(principalRepaid)}`,
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Wallet className="h-4 w-4" />,
    },
    {
      label: "Monthly Interest at Applied Rate",
      value: formatINR(currentMonthlyInterest),
      sub: `${appliedMonthlyRatePercent}% / month • ${appliedRateLabel} (${(appliedMonthlyRatePercent * 12).toFixed(2)}% P.A.)`,
      cardClass: "bg-linear-to-br from-rose-50 via-white to-rose-50/70 border-rose-200/80",
      iconClass: "bg-rose-100 text-rose-700",
      icon: <Percent className="h-4 w-4" />,
    },
    {
      label: rawLoan?.is_overdue ? "Overdue Payment Due" : "Next Payment Due",
      value: nextDueRow ? formatDateIN(nextDueRow.dueDate) : "All Paid",
      sub: rawLoan?.is_overdue
        ? `Overdue rate active • ${Number(rawLoan.days_since_last_payment || 0)} days since payment`
        : `${paidCount} repayment${paidCount === 1 ? "" : "s"} recorded`,
      cardClass: rawLoan?.is_overdue
        ? "bg-linear-to-br from-red-50 via-white to-rose-50/70 border-red-200/80"
        : "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: rawLoan?.is_overdue ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700",
      icon: <Calendar className="h-4 w-4" />,
    },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Royal Blue Hero Header */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("goldLoans.title", "Gold Loans"), href: "/gold-loans" },
                { label: loan.loanNo },
              ]}
            />
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-extrabold text-white">{loan.loanNo}</h1>
              {loan.fileNo && (
                <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white">
                  Khata / File: {loan.fileNo}
                </span>
              )}
              <Badge
                dot
                variant={
                  outstandingPrincipal === 0
                    ? "info"
                    : loan.status === "Active"
                    ? "success"
                    : loan.status === "Overdue"
                    ? "error"
                    : "warning"
                }
              >
                {outstandingPrincipal === 0 ? "Closed" : loan.status}
              </Badge>
              {loan.status === "Active" && loan.disbursementStatus && (
                <Badge
                  variant={loan.disbursementStatus === "disbursed" ? "success" : "warning"}
                >
                  {loan.disbursementStatus === "disbursed"
                    ? "Disbursed"
                    : "Pending Disbursement"}
                </Badge>
              )}
            </div>
            <p className="text-sm text-blue-100">
              {loan.memberName} ({loan.memberId}) • {loan.phone}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isBackendSession && loan.status === "Pending Review" && (
              <>
                <Button
                  size="sm"
                  variant="success"
                  disabled={isReviewing}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={() => handleReviewLoan("active")}
                >
                  Approve &amp; Activate
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={isReviewing}
                  icon={<XCircle className="h-4 w-4" />}
                  onClick={() => handleReviewLoan("rejected")}
                >
                  Reject
                </Button>
              </>
            )}
            {loan.status === "Active" && loan.disbursementStatus !== "disbursed" && (
              <Link href="/disbursements">
                <Button
                  size="sm"
                  className="bg-amber-400 text-amber-950 hover:bg-amber-300 font-bold shadow-sm"
                  icon={<Banknote className="h-4 w-4" />}
                >
                  Proceed to Disbursements →
                </Button>
              </Link>
            )}
            <Link href="/gold-loans">
              <Button
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                {t("goldLoanDetail.backToGoldLoans", "Back to Gold Loans")}
              </Button>
            </Link>
            {nextDueRow && loan.disbursementStatus === "disbursed" && outstandingPrincipal > 0 && (
              <>
                {isBackendSession && (
                  <Button
                    className="bg-emerald-500 text-white hover:bg-emerald-600 font-bold shadow-sm border border-emerald-300/40"
                    icon={<Plus className="h-4 w-4" />}
                    onClick={() => {
                      setTopupAmountInput(
                        topupSummary && topupSummary.available_topup >= 1000
                          ? String(topupSummary.available_topup)
                          : ""
                      );
                      setIsTopupModalOpen(true);
                    }}
                  >
                    Apply for Top-Up
                  </Button>
                )}
                <Button
                  className="bg-rose-600 text-white hover:bg-rose-700 font-bold shadow-sm border border-rose-400/40"
                  icon={<Send className="h-4 w-4" />}
                  onClick={() =>
                    setNoticeTarget({
                      id: rawLoan?.id ?? loan.loanNo,
                      loan_number: loan.loanNo,
                      member_name: loan.memberName,
                      member_code: loan.memberId,
                      member_phone: loan.phone,
                      member_email: (rawLoan?.member as { email?: string | null } | undefined)?.email ?? null,
                      outstanding_principal: outstandingPrincipal,
                      interest_due: loan.monthlyInterestDue,
                      days_overdue: Number(rawLoan?.days_since_last_payment || 0),
                    })
                  }
                >
                  {t("goldLoanDetail.sendNotice", "Send Notice")}
                </Button>
                <Button
                  className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                  icon={<Banknote className="h-4 w-4" />}
                  onClick={() => openCollectModal(nextDueRow)}
                >
                  {t("goldLoanDetail.collectPayment", "Collect Payment")}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Pastel KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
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

        {/* Details & Full 12-Month EMI Schedule */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="space-y-4">
            <Card className="rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                  <Coins className="h-4 w-4" />
                  <span>Collateral &amp; Member Info</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="info">{loan.purity}</Badge>
                  {isBackendSession && (
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Pencil className="h-3 w-3" />}
                      onClick={() => {
                        setTermsDraft({
                          loanAmount: String(rawLoan?.loan_amount ?? loan.sanctionedAmount),
                          ornamentType: rawLoan?.ornament_type || loan.ornamentSummary,
                          purity: (rawLoan?.purity === "24K" || rawLoan?.purity === "22K" || rawLoan?.purity === "20K" || rawLoan?.purity === "18K") ? rawLoan.purity : loan.purity,
                          schemeName: rawLoan?.scheme_name || "TARKA Flexible Gold Loan",
                          reconciliationReason: "",
                          baseMonthlyRate: String(rawLoan?.base_monthly_rate ?? monthlyRatePercent),
                          overdueMonthlyRate: String(rawLoan?.overdue_monthly_rate ?? 2.5),
                          overdueDaysThreshold: String(rawLoan?.overdue_days_threshold ?? 180),
                          secondOverdueMonthlyRate: String(rawLoan?.second_overdue_monthly_rate ?? 3),
                          secondOverdueDaysThreshold: String(rawLoan?.second_overdue_days_threshold ?? 365),
                          processingFee: String(rawLoan?.processing_fee ?? 0),
                          grossWeightGrams: String(rawLoan?.gross_weight_grams ?? loan.grossWeightGrams),
                          netWeightGrams: String(rawLoan?.net_weight_grams ?? loan.grossWeightGrams),
                          visitDate: rawLoan?.visit_date || "",
                          visitSlot: rawLoan?.visit_slot || "",
                        });
                        setIsTermsOpen(true);
                      }}
                    >
                      Edit Terms
                    </Button>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <dt className="text-xs text-neutral-500">Borrower</dt>
                  <dd className="font-bold text-neutral-900 mt-0.5">
                    {loan.memberName} <span className="font-mono text-xs text-primary-700">({loan.memberId})</span>
                  </dd>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                  <dt className="text-xs text-neutral-500">Pledged Ornaments</dt>
                  <dd className="font-bold text-neutral-900 mt-0.5">{loan.ornamentSummary}</dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                    <dt className="text-xs text-neutral-500">Gross / Net Weight</dt>
                    <dd className="font-bold text-neutral-900 mt-0.5">
                      {rawLoan?.gross_weight_grams ?? loan.grossWeightGrams}g /{" "}
                      <span className="text-amber-800">{rawLoan?.net_weight_grams ?? loan.grossWeightGrams}g</span>
                    </dd>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                    <dt className="text-xs text-neutral-500">Base Interest Rate</dt>
                    <dd className="font-bold text-neutral-900 mt-0.5">
                      {monthlyRatePercent}%/mo ({loan.interestRatePA}% P.A.)
                    </dd>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-border-light flex items-center justify-between gap-2">
                  <div>
                    <dt className="text-xs text-neutral-500">Processing Fee</dt>
                    <dd className="font-bold text-neutral-900 mt-0.5">
                      {formatINR(Number(rawLoan?.processing_fee ?? 0))}
                    </dd>
                  </div>
                </div>
                {(rawLoan?.visit_date || rawLoan?.visit_slot) && (
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 flex items-center gap-2.5">
                    <Calendar className="h-4 w-4 text-primary-700 shrink-0" />
                    <div>
                      <dt className="text-xs text-primary-800 font-semibold">
                        Scheduled Branch Visit (Gold Submission)
                      </dt>
                      <dd className="text-xs font-bold text-neutral-900 mt-0.5">
                        {[rawLoan.visit_date, rawLoan.visit_slot].filter(Boolean).join(" • ")}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>

              {/* Pledged Ornaments Breakdown (if multiple/detailed items) */}
              {rawLoan?.ornaments && rawLoan.ornaments.length > 0 && (
                <div className="rounded-xl border border-amber-200/80 bg-white p-3 space-y-2.5">
                  <p className="text-xs font-bold text-amber-900">
                    Itemized Ornaments ({rawLoan.ornaments.length})
                  </p>
                  <div className="space-y-2">
                    {rawLoan.ornaments.map((orn, idx) => (
                      <div
                        key={`${orn.ornament_type}-${idx}`}
                        className="flex items-center justify-between gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {orn.photo_url ? (
                            <a href={orn.photo_url} target="_blank" rel="noreferrer" className="shrink-0">
                              <img
                                src={orn.photo_url}
                                alt={orn.ornament_type}
                                className="w-10 h-10 rounded-lg object-cover border border-amber-200 bg-white"
                              />
                            </a>
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-amber-100/70 text-amber-700 flex items-center justify-center shrink-0 font-bold">
                              #{idx + 1}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-neutral-900 truncate">{orn.ornament_type}</p>
                            <p className="text-[11px] text-neutral-500">
                              {orn.purity} • Gross: {orn.gross_weight_grams}g • Net: {orn.net_weight_grams}g
                            </p>
                          </div>
                        </div>
                        {orn.market_value !== undefined && (
                          <span className="font-bold text-neutral-800 shrink-0">
                            {formatINR(orn.market_value)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pledged Gold Ornament Photo */}
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <ImageIcon className="h-3.5 w-3.5" /> Pledged Gold Photo
                  </span>
                  {isBackendSession && (
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-50 cursor-pointer">
                      <UploadCloud className="h-3 w-3" />
                      <span>{isUploadingPhoto ? "Uploading..." : rawLoan?.gold_photo_url ? "Replace" : "Upload"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg"
                        className="hidden"
                        disabled={isUploadingPhoto}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file || !rawLoan) return;
                          setIsUploadingPhoto(true);
                          try {
                            const fd = new FormData();
                            fd.append("gold_photo", file);
                            const updated = await tarkaApi.uploadGoldLoanPhoto(rawLoan.id, fd);
                            setRawLoan(updated);
                            addToast({ type: "success", message: "Gold ornament photo uploaded" });
                          } catch (err) {
                            addToast({
                              type: "error",
                              message: err instanceof Error ? err.message : "Photo upload failed",
                            });
                          } finally {
                            setIsUploadingPhoto(false);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
                {rawLoan?.gold_photo_url ? (
                  <a href={rawLoan.gold_photo_url} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={rawLoan.gold_photo_url}
                      alt="Pledged gold ornament"
                      className="w-full h-36 object-cover rounded-lg border border-amber-200 bg-white"
                    />
                  </a>
                ) : (
                  <p className="text-[11px] text-neutral-500">No gold ornament photo uploaded yet.</p>
                )}
              </div>

              <div className="pt-1 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-600">Principal Repaid Progress</span>
                  <span className="font-bold text-primary-700">{repaidPercent}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-primary-600 to-emerald-500 transition-all"
                    style={{ width: `${repaidPercent}%` }}
                  />
                </div>
              </div>
            </Card>

            <Card className="rounded-2xl bg-linear-to-b from-amber-50/70 to-white border-amber-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                  <ShieldCheck className="h-4 w-4 text-amber-700" />
                  <span>Repayment Policy</span>
                </div>
                {rawLoan?.is_overdue && (
                  <Badge variant="error">{appliedMonthlyRatePercent}%/mo Penalty Rate Active</Badge>
                )}
              </div>
              <ul className="space-y-1.5 text-xs text-neutral-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Base interest: <span className="font-bold">{Number(rawLoan?.base_monthly_rate ?? monthlyRatePercent)}%/month</span> ({loan.interestRatePA}% P.A.) on remaining principal
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Penalty tier 1: <span className="font-bold">{Number(rawLoan?.overdue_monthly_rate ?? 2.5)}%/month</span> if unpaid for{" "}
                    <span className="font-bold">{Number(rawLoan?.overdue_days_threshold ?? 180)}+ days</span>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Penalty tier 2: <span className="font-bold">{Number(rawLoan?.second_overdue_monthly_rate ?? 3)}%/month</span> if unpaid for{" "}
                    <span className="font-bold">{Number(rawLoan?.second_overdue_days_threshold ?? 365)}+ days</span>; applies to all unpaid cycles.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Minimum principal part-payment:{" "}
                    <span className="font-bold">
                      {formatINR(Math.min(minPrincipalConfig, outstandingPrincipal || minPrincipalConfig))}
                    </span>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Estimated monthly interest on {formatINR(outstandingPrincipal)} at the applied {appliedRateLabel.toLowerCase()} ({appliedMonthlyRatePercent}%/mo):{" "}
                    <span className="font-bold text-primary-700">
                      {formatINR(currentMonthlyInterest)}
                    </span>
                  </span>
                </li>
              </ul>
            </Card>

            <Card className="rounded-2xl border-amber-200/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-light pb-2">
                <div>
                  <h2 className="text-sm font-extrabold text-neutral-900">Reconciliation History</h2>
                  <p className="mt-0.5 text-[11px] text-neutral-500">Applied-loan changes and audit trail</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning">{reconciliationHistory.length} Edit{reconciliationHistory.length === 1 ? "" : "s"}</Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={reconciliationHistory.length === 0 || isExportingReconciliation}
                    loading={isExportingReconciliation}
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={async () => {
                      setIsExportingReconciliation(true);
                      try {
                        await exportGoldLoanReconciliationPdf(
                          loan.loanNo,
                          loan.memberName,
                          loan.memberId,
                          reconciliationHistory
                        );
                        addToast({ type: "success", message: "Reconciliation trail exported" });
                      } catch (error) {
                        addToast({
                          type: "error",
                          message: error instanceof Error ? error.message : "Could not export reconciliation trail",
                        });
                      } finally {
                        setIsExportingReconciliation(false);
                      }
                    }}
                  >
                    Export Trail
                  </Button>
                </div>
              </div>

              {reconciliationHistory.length === 0 ? (
                <p className="py-2 text-xs text-neutral-500">No reconciliation edits recorded.</p>
              ) : (
                <div className="max-h-80 space-y-2 overflow-y-auto">
                  {reconciliationHistory.map((entry) => (
                    <div key={entry.id} className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-neutral-900">Edited by {entry.actor_role}</span>
                        <span className="shrink-0 text-neutral-500">{formatDateIN(String(entry.created_at).slice(0, 10))}</span>
                      </div>
                      <p className="text-neutral-700"><span className="font-bold">Reason:</span> {entry.reason}</p>
                      <div className="space-y-1">
                        {Object.entries(entry.changed_fields).map(([field, change]) => (
                          <p key={field} className="text-neutral-600">
                            <span className="font-mono font-bold text-primary-700">{field}</span>: {String(change.before ?? "—")} → {String(change.after ?? "—")}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card className="lg:col-span-2 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-light">
              <div>
                <h2 className="text-base font-bold text-neutral-900">
                  Billing Cycle &amp; Repayment History
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Flexible interest + principal part-payments (no fixed 12-month EMI)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{paidCount} Receipt{paidCount === 1 ? "" : "s"}</Badge>
                {isBackendSession && rawLoan && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<FileText className="h-3.5 w-3.5" />}
                    onClick={async () => {
                      try {
                        await openGoldLoanAgreementPrintPack(rawLoan.id, {
                          loanOverride: rawLoan,
                        });
                      } catch (err) {
                        addToast({
                          type: "error",
                          message:
                            err instanceof Error ? err.message : "Failed to open 5-Page Pledge PDF",
                        });
                      }
                    }}
                  >
                    5-Page Pledge PDF
                  </Button>
                )}
                {latestPayment && (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={downloadingReceiptId === latestPayment.receipt_id}
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => void handleDownloadLoanHistory()}
                    disabled={(rawLoan?.payments || []).length === 0}
                  >
                    Download Receipt
                  </Button>
                )}
                {nextDueRow && loan.disbursementStatus === "disbursed" && outstandingPrincipal > 0 && (
                  <Button
                    size="sm"
                    icon={<Banknote className="h-3.5 w-3.5" />}
                    onClick={() => openCollectModal(nextDueRow)}
                  >
                    Collect Payment
                  </Button>
                )}
              </div>
            </div>

            {loan.status === "Active" && outstandingPrincipal > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3.5 text-xs">
                <div>
                  <p className="text-neutral-500 font-medium">
                    {loan.monthlyInterestDue > 0 || !isLoanDisbursed
                      ? "Accrued Interest Due"
                      : "Interest for Current Cycle"}
                  </p>
                  <p className="text-sm font-extrabold text-neutral-900 mt-0.5">
                    {loan.monthlyInterestDue > 0
                      ? formatINR(loan.monthlyInterestDue)
                      : isLoanDisbursed && currentMonthlyInterest > 0
                        ? formatINR(currentMonthlyInterest)
                        : "₹0"}
                  </p>
                  {Number(rawLoan?.months_due || 0) > 0 && (
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      {rawLoan?.months_due} month{rawLoan?.months_due === 1 ? "" : "s"} at{" "}
                      {appliedMonthlyRatePercent}%/mo {rawLoan?.is_overdue ? "overdue rate" : "base rate"}
                    </p>
                  )}
                  {loan.monthlyInterestDue <= 0 &&
                    isLoanDisbursed &&
                    currentMonthlyInterest > 0 && (
                      <p className="mt-0.5 text-[11px] text-neutral-500">
                        Payable from {formatDateIN(loan.nextDueDate)}
                      </p>
                    )}
                  {rawLoan && !isLoanDisbursed && (
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      Interest starts after disbursement
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-neutral-500 font-medium">Rate Currently Applied</p>
                  <p className="text-sm font-extrabold text-primary-700 mt-0.5">
                    {appliedMonthlyRatePercent}% / month
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500">
                    {rawLoan?.is_overdue
                      ? `Overdue rate • Base rate ${Number(rawLoan?.base_monthly_rate ?? monthlyRatePercent)}%/mo`
                      : "Base interest rate"}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500 font-medium">
                    {rawLoan?.is_overdue ? "Payment Overdue Since" : "Next Due Date"}
                  </p>
                  <p className="text-sm font-extrabold text-neutral-900 mt-0.5">
                    {formatDateIN(loan.nextDueDate)}
                  </p>
                  {rawLoan?.is_overdue && (
                    <p className="mt-0.5 text-[11px] font-semibold text-red-700">
                      {Number(rawLoan.days_since_last_payment || 0)} days since last payment
                    </p>
                  )}
                </div>
              </div>
            )}

            <Table
              data={(rawLoan?.payments || [])
                .slice()
                .sort((a, b) => {
                  const tDiff =
                    new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
                  return tDiff !== 0 ? tDiff : Number(b.id || 0) - Number(a.id || 0);
                })}
              emptyMessage="No repayments recorded yet"
              columns={[
                {
                  key: "receipt_id",
                  header: "Receipt ID",
                  render: (v) => (
                    <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>
                  ),
                },
                {
                  key: "created_at",
                  header: "Payment Date",
                  render: (v) => (
                    <span className="text-xs font-medium text-neutral-700">
                      {v ? formatDateIN(String(v).slice(0, 10)) : "—"}
                    </span>
                  ),
                },
                {
                  key: "interest_paid",
                  header: "Interest Paid",
                  render: (v) => (
                    <span className="font-semibold text-amber-700">{formatINR(Number(v))}</span>
                  ),
                },
                {
                  key: "interest_waived_amount",
                  header: "Interest Waived",
                  render: (v, row) =>
                    Number(v) > 0 ? (
                      <span
                        className="text-xs font-semibold text-emerald-700"
                        title={row.interest_waiver_reason || undefined}
                      >
                        {formatINR(Number(v))}
                        <span className="block text-[10px] font-medium">
                          at {Number(row.applied_monthly_rate)}% / mo
                        </span>
                      </span>
                    ) : (
                      <span className="text-neutral-400">—</span>
                    ),
                },
                {
                  key: "principal_paid",
                  header: "Principal Paid",
                  render: (v) => (
                    <span className="font-semibold text-emerald-700">{formatINR(Number(v))}</span>
                  ),
                },
                {
                  key: "total_paid",
                  header: "Total Collected",
                  render: (v) => (
                    <span className="font-extrabold text-neutral-900">{formatINR(Number(v))}</span>
                  ),
                },
                {
                  key: "remaining_principal",
                  header: "Remaining Bal.",
                  render: (v) => (
                    <span className="font-mono text-xs font-semibold text-neutral-700">
                      {formatINR(Number(v))}
                    </span>
                  ),
                },
                {
                  key: "payment_mode",
                  header: "Mode",
                  render: (v) => <Badge variant="neutral">{String(v)}</Badge>,
                },
                {
                  key: "collected_by",
                  header: "Collected By",
                  render: (_, row) => {
                    const r = row as unknown as Record<string, unknown>;
                    const details = r.payment_details as Record<string, unknown> | null | undefined;
                    const collector =
                      (r.collected_by_name as string) ||
                      (details?.collected_by_name as string) ||
                      (r.recorded_by_name as string) ||
                      (r.collected_by as string) ||
                      null;
                    return collector ? (
                      <span className="text-xs font-semibold text-neutral-700">{collector}</span>
                    ) : (
                      <span className="text-neutral-400">—</span>
                    );
                  },
                },
                {
                  key: "action",
                  header: "Action",
                  render: (_, row) => {
                    const hasPendingReq = paymentRequests.some(
                      (r) => r.gold_loan_payment_id === row.id && r.status === "pending"
                    );
                    return (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          loading={downloadingReceiptId === row.receipt_id}
                          onClick={() => handleDownloadReceipt(row)}
                          icon={<Download className="h-3.5 w-3.5" />}
                        >
                          Receipt
                        </Button>
                        {isBackendSession && (
                          hasPendingReq ? (
                            <Badge variant="warning">Pending Approval</Badge>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                title="Request Edit (Requires Director Approval)"
                                onClick={() => openEmiRequestModal(row, "edit")}
                                icon={<Pencil className="h-3.5 w-3.5 text-primary-700" />}
                              >
                                Edit Req
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                title="Request Delete (Requires Director Approval)"
                                onClick={() => openEmiRequestModal(row, "delete")}
                                icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                              >
                                Del Req
                              </Button>
                            </>
                          )
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </Card>

          {isBackendSession && paymentRequests.length > 0 && (
            <EmiPaymentRequestsPanel
              requests={paymentRequests}
              isDirector={user?.role === "admin"}
              onReviewed={refreshLoanAndRequests}
              title="EMI Edit / Delete Requests for This Loan"
            />
          )}
        </div>

        {/* Loan Top-Up Facility */}
        {isBackendSession && loan.disbursementStatus === "disbursed" && topupSummary && (
          <Card className="rounded-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Coins className="h-5 w-5 text-emerald-600" />
                <div>
                  <h2 className="text-base font-extrabold text-neutral-900">
                    Loan Top-Up Facility ({topups.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Withdraw unused approved limit or reuse repaid principal on this active loan
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="success"
                disabled={!topupSummary.is_eligible}
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setTopupAmountInput(
                    topupSummary.available_topup >= 1000 ? String(topupSummary.available_topup) : ""
                  );
                  setIsTopupModalOpen(true);
                }}
              >
                Apply for Top-Up
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 text-xs">
              <div>
                <p className="text-neutral-500">Approved Limit</p>
                <p className="text-sm font-extrabold text-neutral-900 mt-0.5">
                  {formatINR(topupSummary.approved_limit)}
                </p>
              </div>
              <div>
                <p className="text-neutral-500">Effective Limit</p>
                <p className="text-sm font-extrabold text-neutral-900 mt-0.5">
                  {formatINR(topupSummary.effective_limit)}
                </p>
              </div>
              <div>
                <p className="text-neutral-500">Outstanding Principal</p>
                <p className="text-sm font-extrabold text-neutral-900 mt-0.5">
                  {formatINR(topupSummary.outstanding_principal)}
                </p>
              </div>
              <div>
                <p className="text-neutral-500">Pending Reserved</p>
                <p className="text-sm font-extrabold text-amber-700 mt-0.5">
                  {formatINR(topupSummary.pending_reserved)}
                </p>
              </div>
              <div>
                <p className="text-emerald-800 font-semibold">Available Top-Up</p>
                <p className="text-sm font-extrabold text-emerald-700 mt-0.5">
                  {formatINR(topupSummary.available_topup)}
                </p>
              </div>
            </div>

            {!topupSummary.is_eligible && topupSummary.block_reason && (
              <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {topupSummary.block_reason}
              </p>
            )}

            {topups.length > 0 && (
              <div className="space-y-2.5">
                {topups.map((tu) => (
                  <div
                    key={tu.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/60 p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-neutral-900">
                          {tu.topup_number}
                        </span>
                        <Badge
                          variant={
                            tu.status === "disbursed"
                              ? "success"
                              : tu.status === "approved_pending_disbursement"
                                ? "info"
                                : tu.status === "rejected"
                                  ? "error"
                                  : "warning"
                          }
                        >
                          {tu.status === "approved_pending_disbursement"
                            ? "Approved — Pending Disbursement"
                            : tu.status}
                        </Badge>
                      </div>
                      <p className="text-sm font-bold text-neutral-900">
                        Amount: {formatINR(Number(tu.approved_amount ?? tu.requested_amount))} • Fee:{" "}
                        {formatINR(Number(tu.processing_fee || 0))}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Requested{" "}
                        {(() => {
                          const rawDate =
                            tu.created_at ||
                            (tu as unknown as { createdAt?: string }).createdAt;
                          return rawDate ? formatDateIN(String(rawDate).slice(0, 10)) : "—";
                        })()}
                        {tu.assigned_cashier_name ? ` • Cashier: ${tu.assigned_cashier_name}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {tu.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="success"
                            disabled={reviewingTopupId === tu.id}
                            onClick={async () => {
                              setReviewingTopupId(tu.id);
                              try {
                                await tarkaApi.reviewGoldLoanTopUp(tu.id, { status: "approved" });
                                const [summary, list] = await Promise.all([
                                  tarkaApi.getGoldLoanTopUpSummary(rawLoan!.id),
                                  tarkaApi.getGoldLoanTopUps(rawLoan!.id),
                                ]);
                                setTopupSummary(summary);
                                setTopups(list);
                                addToast({
                                  type: "success",
                                  message: `Top-Up ${tu.topup_number} approved & assigned to cashier`,
                                });
                              } catch (err) {
                                addToast({
                                  type: "error",
                                  message: err instanceof Error ? err.message : "Failed to approve Top-Up",
                                });
                              } finally {
                                setReviewingTopupId(null);
                              }
                            }}
                          >
                            Approve &amp; Assign Cashier
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={reviewingTopupId === tu.id}
                            onClick={async () => {
                              setReviewingTopupId(tu.id);
                              try {
                                await tarkaApi.reviewGoldLoanTopUp(tu.id, { status: "rejected" });
                                const [summary, list] = await Promise.all([
                                  tarkaApi.getGoldLoanTopUpSummary(rawLoan!.id),
                                  tarkaApi.getGoldLoanTopUps(rawLoan!.id),
                                ]);
                                setTopupSummary(summary);
                                setTopups(list);
                                addToast({ type: "info", message: `Top-Up ${tu.topup_number} rejected` });
                              } catch (err) {
                                addToast({
                                  type: "error",
                                  message: err instanceof Error ? err.message : "Failed to reject Top-Up",
                                });
                              } finally {
                                setReviewingTopupId(null);
                              }
                            }}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                      {tu.status === "approved_pending_disbursement" && (
                        <Link href="/disbursements">
                          <Button size="sm" variant="outline">
                            Proceed to Disbursements →
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {/* Issued Loan Notices */}
        {isBackendSession && loan.disbursementStatus === "disbursed" && (
          <Card className="rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-rose-600" />
                <div>
                  <h2 className="text-base font-extrabold text-neutral-900">
                    {t("goldLoanDetail.issuedNoticesTitle", "Issued Official Notices")} ({notices.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {t("goldLoanDetail.issuedNoticesSub", "Overdue reminders, NPA demand notices, and auction warnings sent to the member")}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="danger"
                icon={<Send className="h-3.5 w-3.5" />}
                onClick={() =>
                  setNoticeTarget({
                    id: rawLoan?.id ?? loan.loanNo,
                    loan_number: loan.loanNo,
                    member_name: loan.memberName,
                    member_code: loan.memberId,
                    member_phone: loan.phone,
                    member_email: (rawLoan?.member as { email?: string | null } | undefined)?.email ?? null,
                    outstanding_principal: outstandingPrincipal,
                    interest_due: loan.monthlyInterestDue,
                    days_overdue: Number(rawLoan?.days_since_last_payment || 0),
                  })
                }
              >
                {t("goldLoanDetail.sendNotice", "Send Notice")}
              </Button>
            </div>

            {notices.length === 0 ? (
              <p className="text-xs text-neutral-500 py-3">
                No notices have been issued for this loan yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {notices.map((n) => (
                  <div
                    key={n.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/60 p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-neutral-900">
                          {n.notice_number}
                        </span>
                        <Badge
                          variant={
                            n.notice_type === "final_auction"
                              ? "error"
                              : n.notice_type === "npa_demand"
                                ? "warning"
                                : "info"
                          }
                        >
                          {n.notice_type === "final_auction"
                            ? "Final Auction"
                            : n.notice_type === "npa_demand"
                              ? "NPA Demand"
                              : "Overdue Reminder"}
                        </Badge>
                        <Badge
                          variant={
                            n.email_status === "sent"
                              ? "success"
                              : n.email_status === "failed"
                                ? "error"
                                : "neutral"
                          }
                        >
                          Email: {n.email_status}
                        </Badge>
                      </div>
                      <p className="text-sm font-bold text-neutral-900">{n.subject}</p>
                      <p className="text-[11px] text-neutral-500">
                        Sent {formatDateIN(n.sent_at.slice(0, 10))} by {n.sent_by_name || "Staff"} • Overdue:{" "}
                        {n.days_overdue_at_send}d • Dues:{" "}
                        {formatINR(Number(n.outstanding_principal_at_send) + Number(n.interest_due_at_send))}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={downloadingNoticeId === n.id}
                      icon={<Download className="h-3.5 w-3.5" />}
                      onClick={async () => {
                        setDownloadingNoticeId(n.id);
                        try {
                          const blob = await tarkaApi.fetchNoticePdfBlob(n.id);
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `Notice-${n.notice_number}.pdf`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 5000);
                        } catch (err) {
                          addToast({
                            type: "error",
                            message: err instanceof Error ? err.message : "Failed to download PDF",
                          });
                        } finally {
                          setDownloadingNoticeId(null);
                        }
                      }}
                    >
                      {t("goldLoanDetail.downloadPdf", "Download PDF")}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        <SendLoanNoticeModal
          loan={noticeTarget}
          onClose={() => setNoticeTarget(null)}
          onSuccess={(res) =>
            setNotices((prev) => [...(res.notices ?? [res.notice]), ...prev])
          }
        />

        {/* Apply for Top-Up Modal */}
        <Modal
          isOpen={isTopupModalOpen}
          onClose={() => {
            if (!isSubmittingTopup) setIsTopupModalOpen(false);
          }}
          title="Apply for Loan Top-Up"
          subtitle={`${loan.loanNo} • ${loan.memberName}`}
          icon={<Coins className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button
                variant="outline"
                disabled={isSubmittingTopup}
                onClick={() => setIsTopupModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="apply-topup-form"
                variant="success"
                loading={isSubmittingTopup}
                disabled={
                  !topupSummary?.is_eligible ||
                  Number(topupAmountInput) < 1000 ||
                  Number(topupAmountInput) > (topupSummary?.available_topup || 0)
                }
              >
                Submit Top-Up Request
              </Button>
            </>
          }
        >
          {topupSummary && (
            <form
              id="apply-topup-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!rawLoan || isSubmittingTopup) return;
                setIsSubmittingTopup(true);
                try {
                  const created = await tarkaApi.requestGoldLoanTopUp(rawLoan.id, {
                    requested_amount: Math.round(Number(topupAmountInput)),
                  });
                  const [summary, list] = await Promise.all([
                    tarkaApi.getGoldLoanTopUpSummary(rawLoan.id),
                    tarkaApi.getGoldLoanTopUps(rawLoan.id),
                  ]);
                  setTopupSummary(summary);
                  setTopups(list);
                  setIsTopupModalOpen(false);
                  addToast({
                    type: "success",
                    message: `Top-Up ${created.topup_number} submitted for approval`,
                  });
                } catch (err) {
                  addToast({
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to submit Top-Up",
                  });
                } finally {
                  setIsSubmittingTopup(false);
                }
              }}
              className="space-y-4"
            >
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-neutral-500 block">Approved Limit</span>
                  <strong className="text-sm text-neutral-900">
                    {formatINR(topupSummary.effective_limit)}
                  </strong>
                </div>
                <div>
                  <span className="text-neutral-500 block">Outstanding</span>
                  <strong className="text-sm text-neutral-900">
                    {formatINR(topupSummary.outstanding_principal)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-emerald-800 font-semibold block">Available Top-Up</span>
                  <strong className="text-sm text-emerald-700">
                    {formatINR(topupSummary.available_topup)}
                  </strong>
                </div>
              </div>

              <Input
                label="Top-Up Amount (₹) *"
                type="number"
                min={1000}
                max={topupSummary.available_topup}
                value={topupAmountInput}
                onChange={(e) => setTopupAmountInput(e.target.value)}
                helperText={`Min ₹1,000 • Max ${formatINR(topupSummary.available_topup)}`}
                required
              />
            </form>
          )}
        </Modal>

        {/* Edit Gold Loan Terms Modal */}
        <Modal
          isOpen={isTermsOpen}
          onClose={() => {
            if (!isSavingTerms) setIsTermsOpen(false);
          }}
          title="Edit Gold Loan Terms"
          subtitle={`${loan.loanNo} • ${loan.memberName}`}
          icon={<Pencil className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isSavingTerms} onClick={() => setIsTermsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="edit-gold-terms-form" loading={isSavingTerms}>
                Save Terms
              </Button>
            </>
          }
        >
          <form
            id="edit-gold-terms-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rawLoan || isSavingTerms) return;
              setIsSavingTerms(true);
              try {
                const updated = await tarkaApi.updateGoldLoanTerms(rawLoan.id, {
                  reason: termsDraft.reconciliationReason.trim() || "Updated by staff",
                  loan_amount: loan.disbursementStatus !== "disbursed" ? Number(termsDraft.loanAmount) : undefined,
                  ornament_type: termsDraft.ornamentType.trim(),
                  purity: termsDraft.purity,
                  scheme_name: termsDraft.schemeName.trim(),
                  base_monthly_rate: Number(termsDraft.baseMonthlyRate),
                  overdue_monthly_rate: Number(termsDraft.overdueMonthlyRate),
                  overdue_days_threshold: Number(termsDraft.overdueDaysThreshold),
                  second_overdue_monthly_rate: Number(termsDraft.secondOverdueMonthlyRate),
                  second_overdue_days_threshold: Number(termsDraft.secondOverdueDaysThreshold),
                  processing_fee:
                    loan.disbursementStatus !== "disbursed"
                      ? Math.round(Number(termsDraft.processingFee) || 0)
                      : undefined,
                  gross_weight_grams: Number(termsDraft.grossWeightGrams),
                  net_weight_grams: Number(termsDraft.netWeightGrams),
                  visit_date: /^\d{4}-\d{2}-\d{2}$/.test(termsDraft.visitDate.trim())
                    ? termsDraft.visitDate.trim()
                    : null,
                  visit_slot: termsDraft.visitSlot.trim() || null,
                });
                setRawLoan(updated);
                try {
                  const history = await tarkaApi.getGoldLoanReconciliations(updated.id);
                  setReconciliationHistory(history);
                } catch {
                  // The details screen will still refresh through the page state effect.
                }
                setLoan({
                  ...mapBackendGoldLoan(updated),
                  minPrincipalRule: minPrincipalConfig,
                });
                setIsTermsOpen(false);
                addToast({ type: "success", message: "Gold loan terms updated" });
              } catch (err) {
                addToast({
                  type: "error",
                  message: err instanceof Error ? err.message : "Failed to update terms",
                });
              } finally {
                setIsSavingTerms(false);
              }
            }}
            className="space-y-5"
          >
            <section className="space-y-3">
              <div>
                <h4 className="text-sm font-bold text-neutral-900">Loan &amp; collateral</h4>
                <p className="mt-0.5 text-xs text-neutral-500">Sanction, scheme and pledged-gold details.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-neutral-200 bg-neutral-50/65 p-4">
                <Input
                  label="Sanctioned Loan Amount (₹)"
                  type="number"
                  min="1"
                  disabled={loan.disbursementStatus === "disbursed"}
                  value={termsDraft.loanAmount}
                  onChange={(e) => setTermsDraft({ ...termsDraft, loanAmount: e.target.value })}
                  helperText={loan.disbursementStatus === "disbursed" ? "Locked after disbursement" : undefined}
                  required
                />
                <Input
                  label="Ornament / Collateral Description"
                  value={termsDraft.ornamentType}
                  onChange={(e) => setTermsDraft({ ...termsDraft, ornamentType: e.target.value })}
                  required
                />
                <Select
                  label="Gold Purity"
                  value={termsDraft.purity}
                  onChange={(e) => setTermsDraft({ ...termsDraft, purity: e.target.value as "24K" | "22K" | "20K" | "18K" })}
                  options={[{ label: "24K", value: "24K" }, { label: "22K", value: "22K" }, { label: "20K", value: "20K" }, { label: "18K", value: "18K" }]}
                />
                <Input
                  label="Scheme Name"
                  value={termsDraft.schemeName}
                  onChange={(e) => setTermsDraft({ ...termsDraft, schemeName: e.target.value })}
                  required
                />
                <Input
                  label="Gross Weight (g)"
                  type="number"
                  step="0.1"
                  min="1"
                  value={termsDraft.grossWeightGrams}
                  onChange={(e) => setTermsDraft({ ...termsDraft, grossWeightGrams: e.target.value })}
                  required
                />
                <Input
                  label="Net Weight (g)"
                  type="number"
                  step="0.1"
                  min="1"
                  value={termsDraft.netWeightGrams}
                  onChange={(e) => setTermsDraft({ ...termsDraft, netWeightGrams: e.target.value })}
                  required
                />
              </div>
            </section>

            <section className="space-y-3 rounded-2xl border border-blue-100 bg-linear-to-br from-blue-50/75 via-white to-indigo-50/50 p-4">
              <div>
                <h4 className="text-sm font-bold text-neutral-900">Repayment &amp; penalty schedule</h4>
                <p className="mt-0.5 text-xs leading-relaxed text-neutral-600">
                  The highest reached rate applies to every unpaid cycle. Tier 2 must be higher and start later than Tier 1.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Base Monthly Rate (%)"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={termsDraft.baseMonthlyRate}
                  onChange={(e) => setTermsDraft({ ...termsDraft, baseMonthlyRate: e.target.value })}
                  required
                />
                <Input
                  label="Penalty Tier 1 Rate (% / mo)"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={termsDraft.overdueMonthlyRate}
                  onChange={(e) => setTermsDraft({ ...termsDraft, overdueMonthlyRate: e.target.value })}
                  required
                />
                <Input
                  label="Penalty Tier 1 Threshold (Days)"
                  type="number"
                  min="1"
                  value={termsDraft.overdueDaysThreshold}
                  onChange={(e) => setTermsDraft({ ...termsDraft, overdueDaysThreshold: e.target.value })}
                  required
                />
                <Input
                  label="Penalty Tier 2 Rate (% / mo)"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="30"
                  value={termsDraft.secondOverdueMonthlyRate}
                  onChange={(e) => setTermsDraft({ ...termsDraft, secondOverdueMonthlyRate: e.target.value })}
                  helperText={`Must exceed Tier 1 rate (${termsDraft.overdueMonthlyRate}%/mo).`}
                  required
                />
                <Input
                  label="Penalty Tier 2 Threshold (Days)"
                  type="number"
                  min="1"
                  value={termsDraft.secondOverdueDaysThreshold}
                  onChange={(e) => setTermsDraft({ ...termsDraft, secondOverdueDaysThreshold: e.target.value })}
                  helperText={`Must be greater than ${termsDraft.overdueDaysThreshold} days.`}
                  required
                />
              </div>
            </section>

            <section className="space-y-3">
              <div>
                <h4 className="text-sm font-bold text-neutral-900">Fees &amp; branch visit</h4>
                <p className="mt-0.5 text-xs text-neutral-500">Optional visit scheduling and fee details.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-neutral-200 bg-neutral-50/65 p-4">
                <Input
                  label="Processing Fee (₹)"
                  type="number"
                  min="0"
                  disabled={loan.disbursementStatus === "disbursed"}
                  value={termsDraft.processingFee}
                  onChange={(e) => setTermsDraft({ ...termsDraft, processingFee: e.target.value })}
                  helperText={loan.disbursementStatus === "disbursed" ? "Locked after disbursement" : undefined}
                />
                <Input
                  label="Branch Visit Date"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={/^\d{4}-\d{2}-\d{2}$/.test(termsDraft.visitDate) ? termsDraft.visitDate : ""}
                  onChange={(e) => setTermsDraft({ ...termsDraft, visitDate: e.target.value })}
                />
                <Select
                  label="Branch Visit Slot"
                  value={termsDraft.visitSlot}
                  onChange={(e) => setTermsDraft({ ...termsDraft, visitSlot: e.target.value })}
                  options={[
                    { label: "Not scheduled", value: "" },
                    { label: "10:30 AM – 11:30 AM", value: "10:30 AM – 11:30 AM" },
                    { label: "11:30 AM – 12:30 PM", value: "11:30 AM – 12:30 PM" },
                    { label: "12:30 PM – 01:30 PM", value: "12:30 PM – 01:30 PM" },
                    { label: "02:30 PM – 03:30 PM", value: "02:30 PM – 03:30 PM" },
                    { label: "03:30 PM – 04:30 PM", value: "03:30 PM – 04:30 PM" },
                    { label: "04:30 PM – 05:30 PM", value: "04:30 PM – 05:30 PM" },
                  ]}
                />
              </div>
            </section>

            <div className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
              <label htmlFor="gold-loan-reconciliation-reason" className="block text-xs font-semibold text-neutral-800">
                Reconciliation reason (Optional)
              </label>
              <textarea
                id="gold-loan-reconciliation-reason"
                rows={3}
                maxLength={500}
                placeholder="Optional note for why these loan terms were updated"
                value={termsDraft.reconciliationReason}
                onChange={(e) => setTermsDraft({ ...termsDraft, reconciliationReason: e.target.value })}
                className="w-full resize-y rounded-xl border border-amber-200 bg-white px-3.5 py-3 text-sm text-neutral-900 placeholder:text-neutral-400 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
              <p className="text-xs text-neutral-500">Optional audit trail note. {termsDraft.reconciliationReason.length}/500 characters.</p>
            </div>
          </form>

          {reconciliationHistory.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
              <p className="font-extrabold text-amber-950">Edit Audit Trail</p>
              {reconciliationHistory.slice(0, 5).map((entry) => (
                <div key={entry.id} className="rounded-lg bg-white border border-amber-200 p-2.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Edited by {entry.actor_role}</span>
                    <span className="text-neutral-500">{formatDateIN(String(entry.created_at).slice(0, 10))}</span>
                  </div>
                  <p className="mt-1"><span className="font-bold">Reason:</span> {entry.reason}</p>
                  {Object.entries(entry.changed_fields).map(([field, change]) => (
                    <p key={field} className="mt-1 text-neutral-600">
                      <span className="font-mono font-bold text-primary-700">{field}</span>: {String(change.before ?? "—")} → {String(change.after ?? "—")}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Modal>

        {/* Collect Specific Month EMI Payment Modal */}
        <Modal
          isOpen={!!selectedRow}
          onClose={closeCollectModal}
          title="Collect Gold Loan Payment"
          subtitle={`${loan.loanNo} • ${loan.memberName} (${loan.memberId})`}
          icon={<Banknote className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isPaying} onClick={closeCollectModal}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="gold-emi-form"
                disabled={
                  isPaying ||
                  !selectedRow ||
                  !isPaymentModeValid(
                    collectionMethod,
                    paymentDetails,
                    cashDenominations,
                    Math.round(
                      interestAmountToCollect +
                        (paymentMode === "interest_plus_principal"
                          ? Math.max(0, Number(principalInput) || 0)
                          : 0)
                    )
                  ) ||
                  !isWaiverFormValid
                }
                icon={<CheckCircle2 className="h-4 w-4" />}
              >
                {isPaying ? "Recording..." : "Confirm & Collect"}
              </Button>
            </>
          }
        >
          {selectedRow && (
            <form id="gold-emi-form" onSubmit={handleRecordEmi} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-neutral-800 space-y-1">
                <p>
                  <span className="font-bold">Interest Due Now:</span>{" "}
                  {selectedRow.interestDue > 0
                    ? `${formatINR(selectedRow.interestDue)} (${paymentEffectiveRate}% / month — ${paymentIsOverdue ? "overdue rate" : "base rate"})`
                    : "₹0 (not due yet)"}
                </p>
                {selectedRow.interestDue <= 0 &&
                  isLoanDisbursed &&
                  currentMonthlyInterest > 0 && (
                    <p>
                      <span className="font-bold">Current cycle amount:</span>{" "}
                      {formatINR(currentMonthlyInterest)}, payable from{" "}
                      {formatDateIN(loan.nextDueDate)}
                    </p>
                  )}
                {paymentIsOverdue && (
                  <p>
                    <span className="font-bold">Original rate for future cycles:</span>{" "}
                    {paymentBaseRate}% / month
                  </p>
                )}
                <p>
                  <span className="font-bold">Outstanding Principal:</span>{" "}
                  {formatINR(outstandingPrincipal)}
                </p>
              </div>

              {selectedRow.interestDue > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-neutral-700">Select Payment Type</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMode("only_interest")}
                      className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                        paymentMode === "only_interest"
                          ? "bg-blue-50 border-primary-500 text-primary-900"
                          : "bg-white border-border text-neutral-700 hover:bg-neutral-50"
                      }`}
                    >
                      <p className="text-sm font-bold">1. Only Interest</p>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Pay {formatINR(interestAmountToCollect)} interest
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={isPartialMonths}
                      onClick={() => setPaymentMode("interest_plus_principal")}
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        isPartialMonths
                          ? "bg-neutral-100 border-neutral-200 text-neutral-400 cursor-not-allowed"
                          : paymentMode === "interest_plus_principal"
                            ? "bg-blue-50 border-primary-500 text-primary-900 cursor-pointer"
                            : "bg-white border-border text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      }`}
                    >
                      <p className="text-sm font-bold">2. Interest + Principal</p>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {isPartialMonths
                          ? `Clear all ${paymentMonthsDue} months to repay principal`
                          : `Principal min ${formatINR(Math.min(loan.minPrincipalRule, outstandingPrincipal))}`}
                      </p>
                    </button>
                  </div>
                  {paymentMonthsDue > 1 && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-bold text-neutral-800">
                          Months of Interest to Pay
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          Paying {effectiveMonthsToPay} of {paymentMonthsDue} due months
                        </p>
                      </div>
                      <select
                        aria-label="Months of interest to pay"
                        value={effectiveMonthsToPay}
                        onChange={(e) => {
                          const nextM = Number(e.target.value);
                          setInterestMonths(nextM);
                          if (nextM < paymentMonthsDue) {
                            setPaymentMode("only_interest");
                          }
                        }}
                        className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-primary-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                      >
                        {Array.from({ length: paymentMonthsDue }, (_, idx) => idx + 1).map((m) => (
                          <option key={m} value={m}>
                            {m} {m === 1 ? "month" : "months"}
                            {m === paymentMonthsDue ? " (All due)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs font-semibold text-emerald-900">
                  No interest is due for collection right now. Any payment recorded now will directly reduce your Principal balance (min {formatINR(Math.min(loan.minPrincipalRule, outstandingPrincipal))}).
                </div>
              )}

              {canApplyInterestWaiver && paymentIsOverdue && selectedRow.interestDue > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-3">
                  <label className="flex items-start gap-2.5 text-sm font-bold text-neutral-800">
                    <input
                      type="checkbox"
                      checked={isInterestWaiverEnabled}
                      onChange={(e) => setIsInterestWaiverEnabled(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-amber-600"
                    />
                    <span>
                      Apply a one-time interest waiver
                      <span className="mt-0.5 block text-xs font-normal text-neutral-600">
                        Only this collection changes. Billing restarts at the base rate; the normal overdue rule can apply again later.
                      </span>
                    </span>
                  </label>
                  {isInterestWaiverEnabled && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Rate for this collection (% / month)"
                          type="number"
                          min={paymentBaseRate}
                          max={paymentEffectiveRate}
                          step="0.01"
                          value={interestWaiverRateInput}
                          onChange={(e) => setInterestWaiverRateInput(e.target.value)}
                          helperText={`Choose from ${paymentBaseRate}% up to (but not including) ${paymentEffectiveRate}%.`}
                          required
                        />
                        <Input
                          label="Waiver reason (required)"
                          value={interestWaiverReason}
                          onChange={(e) => setInterestWaiverReason(e.target.value)}
                          maxLength={500}
                          helperText="At least 10 characters; saved with the payment audit."
                          required
                        />
                      </div>
                      <div className="rounded-lg bg-white border border-amber-200 p-3 text-xs space-y-1.5">
                        <div className="flex justify-between gap-3">
                          <span className="text-neutral-600">Interest before waiver</span>
                          <span className="font-semibold">{formatINR(selectedRow.interestDue)}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-neutral-600">
                            Interest collected at {interestWaiverRateInput || "—"}% / month
                          </span>
                          <span className="font-bold text-neutral-900">
                            {formatINR(waivedInterestDue)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3 border-t border-amber-100 pt-1.5">
                          <span className="font-bold text-emerald-800">Waiver / savings</span>
                          <span className="font-extrabold text-emerald-800">
                            {formatINR(interestWaivedAmount)}
                          </span>
                        </div>
                        {!isWaiverRateValid && (
                          <p className="pt-1 text-red-700">
                            The selected rate must be below the overdue rate and produce a positive waiver.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {paymentMode === "interest_plus_principal" && (
                  <Input
                    label={`Principal Amount (₹) — Min ${formatINR(loan.minPrincipalRule)}`}
                    type="number"
                    min={loan.minPrincipalRule}
                    max={outstandingPrincipal}
                    value={principalInput}
                    onChange={(e) => setPrincipalInput(e.target.value)}
                  />
                )}
                <Input
                  label="Paid By (Optional)"
                  placeholder={`Defaults to ${loan.memberName}`}
                  value={paidByInput}
                  onChange={(e) => setPaidByInput(e.target.value)}
                  helperText="Leave blank if the borrower is paying in person"
                />
                <Select
                  label="Payment Mode"
                  value={collectionMethod}
                  onChange={(e) => setCollectionMethod(e.target.value as PaymentMode)}
                  options={PAYMENT_MODE_OPTIONS}
                />
              </div>

              <div className="p-3.5 rounded-xl bg-neutral-50 border border-border-light flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-600">Total Payable for {selectedRow.month}</span>
                <span className="text-base font-extrabold text-primary-700">
                  {formatINR(
                    interestAmountToCollect +
                      (paymentMode === "interest_plus_principal" ? Math.max(0, Number(principalInput) || 0) : 0)
                  )}
                </span>
              </div>

              <PaymentModeDetailsInput
                mode={collectionMethod}
                value={paymentDetails}
                onChange={setPaymentDetails}
                cashDenominations={cashDenominations}
                onCashDenominationsChange={setCashDenominations}
                targetAmount={
                  interestAmountToCollect +
                  (paymentMode === "interest_plus_principal" ? Math.max(0, Number(principalInput) || 0) : 0)
                }
                direction="in"
              />
            </form>
          )}
        </Modal>
        <Modal
          isOpen={Boolean(emiRequestTarget)}
          onClose={() => {
            if (!isSubmittingEmiRequest) setEmiRequestTarget(null);
          }}
          title={
            emiRequestTarget?.type === "edit"
              ? "Request EMI Entry Edit"
              : "Request EMI Entry Deletion"
          }
          subtitle={
            emiRequestTarget
              ? `Receipt ${emiRequestTarget.payment.receipt_id} • Sent to Director for approval`
              : undefined
          }
        >
          {emiRequestTarget && (
            <form onSubmit={handleSubmitEmiRequest} className="space-y-4">
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs space-y-1">
                <p className="font-bold text-neutral-800">Current Recorded Entry</p>
                <p className="text-neutral-600">
                  Total: {formatINR(Number(emiRequestTarget.payment.total_paid))} • Interest:{" "}
                  {formatINR(Number(emiRequestTarget.payment.interest_paid))} • Principal:{" "}
                  {formatINR(Number(emiRequestTarget.payment.principal_paid))} • Mode:{" "}
                  {emiRequestTarget.payment.payment_mode}
                </p>
              </div>

              {emiRequestTarget.type === "edit" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Corrected Interest Paid (₹)"
                      type="number"
                      min="0"
                      value={emiRequestForm.interestPaid}
                      onChange={(e) =>
                        setEmiRequestForm((prev) => ({ ...prev, interestPaid: e.target.value }))
                      }
                      required
                    />
                    <Input
                      label="Corrected Principal Paid (₹)"
                      type="number"
                      min="0"
                      value={emiRequestForm.principalPaid}
                      onChange={(e) =>
                        setEmiRequestForm((prev) => ({ ...prev, principalPaid: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-900 flex items-center justify-between">
                    <span>Corrected Total Collected:</span>
                    <span>
                      {formatINR(
                        Math.max(0, Math.round(Number(emiRequestForm.interestPaid) || 0)) +
                          Math.max(0, Math.round(Number(emiRequestForm.principalPaid) || 0))
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label="Corrected Payment Mode"
                      value={emiRequestForm.paymentMode}
                      onChange={(e) =>
                        setEmiRequestForm((prev) => ({ ...prev, paymentMode: e.target.value }))
                      }
                      options={PAYMENT_MODE_OPTIONS}
                    />
                    <Input
                      label="Paid By (Optional)"
                      value={emiRequestForm.paidBy}
                      onChange={(e) =>
                        setEmiRequestForm((prev) => ({ ...prev, paidBy: e.target.value }))
                      }
                    />
                  </div>
                  {(() => {
                    const correctedTotal =
                      Math.max(0, Math.round(Number(emiRequestForm.interestPaid) || 0)) +
                      Math.max(0, Math.round(Number(emiRequestForm.principalPaid) || 0));
                    const originalTotal = Math.round(Number(emiRequestTarget.payment.total_paid) || 0);
                    const wasCash = emiRequestTarget.payment.payment_mode === "Cash";
                    const isCash = emiRequestForm.paymentMode === "Cash";
                    const cashDiff = wasCash ? correctedTotal - originalTotal : correctedTotal;

                    if (isCash && wasCash && cashDiff === 0) {
                      return (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                          Original {formatINR(originalTotal)} cash already recorded — no denomination adjustment needed.
                        </div>
                      );
                    }

                    return (
                      <PaymentModeDetailsInput
                        mode={emiRequestForm.paymentMode as PaymentMode}
                        value={emiEditPaymentDetails}
                        onChange={setEmiEditPaymentDetails}
                        cashDenominations={emiEditCashDenominations}
                        onCashDenominationsChange={setEmiEditCashDenominations}
                        targetAmount={isCash ? Math.abs(cashDiff) : correctedTotal}
                        direction={isCash && cashDiff < 0 ? "out" : "in"}
                      />
                    );
                  })()}
                </div>
              )}

              <Input
                label="Reason for Change Request"
                placeholder="e.g., Entered wrong principal/interest split by mistake during collection"
                value={emiRequestForm.reason}
                onChange={(e) =>
                  setEmiRequestForm((prev) => ({ ...prev, reason: e.target.value }))
                }
                required
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmittingEmiRequest}
                  onClick={() => setEmiRequestTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={emiRequestTarget.type === "delete" ? "danger" : "primary"}
                  loading={isSubmittingEmiRequest}
                >
                  Submit Request to Director
                </Button>
              </div>
            </form>
          )}
        </Modal>

        <TransactionSuccessAnimation
          isOpen={Boolean(successAnim)}
          title={successAnim?.title || ""}
          amount={successAnim?.amount}
          subtitle={successAnim?.subtitle}
          onClose={() => setSuccessAnim(null)}
        />
      </div>
    </DashboardLayout>
  );
}
