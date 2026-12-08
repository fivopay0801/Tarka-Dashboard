"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Banknote, Calendar, CheckCircle2, Coins, Percent, ShieldCheck, Wallet, XCircle } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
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
  PAYMENT_MODE_OPTIONS,
  PaymentModeDetailsInput,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapBackendGoldLoan, tarkaApi, type BackendGoldLoan } from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CashDenominationsPayload,
  GoldLoanRecord,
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
    .reverse()
    .map((p, idx) => {
      const dt = new Date(p.created_at);
      return {
        installmentNo: idx + 1,
        month: `${MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`,
        dueDate: String(p.created_at).slice(0, 10),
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
            interestDue: mapped.monthlyInterestDue,
            principalPaid: 0,
            totalPaid: 0,
            status: i === 0 ? "Due" : "Upcoming",
          };
        })
      : [];
  return [...paidRows, ...upcomingRows];
}

export default function GoldLoanDetailPage() {
  const params = useParams<{ id: string }>();
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const [loan, setLoan] = useState<GoldLoanRecord | null>(null);
  const [isLoadingLoan, setIsLoadingLoan] = useState(true);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  const [outstandingPrincipal, setOutstandingPrincipal] = useState(0);
  const [schedule, setSchedule] = useState<InstallmentRow[]>([]);
  const [selectedRow, setSelectedRow] = useState<InstallmentRow | null>(null);
  const [paymentMode, setPaymentMode] = useState<"only_interest" | "interest_plus_principal">("only_interest");
  const [principalInput, setPrincipalInput] = useState("500");
  const [collectionMethod, setCollectionMethod] = useState<PaymentMode>("Cash");
  const [cashDenominations, setCashDenominations] = useState<CashDenominationsPayload>(
    createEmptyDenominations
  );
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsPayload>(
    createEmptyPaymentDetails
  );

  useEffect(() => {
    if (!isBackendSession) {
      setLoan(null);
      setIsLoadingLoan(false);
      return;
    }
    let cancelled = false;
    setIsLoadingLoan(true);
    tarkaApi
      .getGoldLoanById(params.id)
      .then((gl) => {
        if (cancelled) return;
        const mapped = mapBackendGoldLoan(gl);
        setLoan(mapped);
        setOutstandingPrincipal(mapped.outstandingPrincipal);
        setSchedule(buildBackendSchedule(gl, mapped));
        setPrincipalInput(String(mapped.minPrincipalRule || 500));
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
      setLoan(mapped);
      setOutstandingPrincipal(mapped.outstandingPrincipal);
      setSchedule(buildBackendSchedule(updated, mapped));
      addToast({
        type: status === "active" ? "success" : "info",
        message: status === "active" ? "Gold loan approved & activated" : "Gold loan rejected",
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
  const currentMonthlyInterest = Math.round(outstandingPrincipal * (interestRatePA / 12 / 100));
  const nextDueRow = schedule.find((r) => r.status === "Due" || r.status === "Overdue") || null;

  const principalRepaid = Math.max(0, sanctionedAmount - outstandingPrincipal);
  const repaidPercent =
    sanctionedAmount > 0 ? Math.min(100, Math.round((principalRepaid / sanctionedAmount) * 100)) : 0;

  const openCollectModal = (row: InstallmentRow) => {
    setSelectedRow(row);
    setPaymentMode("only_interest");
    setPrincipalInput(String(loan?.minPrincipalRule || 500));
    setCollectionMethod("Cash");
  };

  const handleRecordEmi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow || !loan || isPaying) return;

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

    const totalCollected = selectedRow.interestDue + principalAmount;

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
        });
        const mapped = mapBackendGoldLoan(res.loan);
        setLoan(mapped);
        setOutstandingPrincipal(mapped.outstandingPrincipal);
        setSchedule(buildBackendSchedule(res.loan, mapped));
        setCashDenominations(createEmptyDenominations());
        setPaymentDetails(createEmptyPaymentDetails());
        setSelectedRow(null);
        addToast({
          type: "success",
          message: `Receipt ${res.payment.receipt_id}: collected ${formatINR(res.payment.total_paid)} (${res.payment.payment_mode})`,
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
    setSelectedRow(null);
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
            {isLoadingLoan ? "Loading gold loan details..." : "Gold loan record not found."}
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
      label: "Monthly Interest Due",
      value: formatINR(currentMonthlyInterest),
      sub: `${monthlyRatePercent}% / month (${loan.interestRatePA}% P.A.)`,
      cardClass: "bg-linear-to-br from-rose-50 via-white to-rose-50/70 border-rose-200/80",
      iconClass: "bg-rose-100 text-rose-700",
      icon: <Percent className="h-4 w-4" />,
    },
    {
      label: "Next Payment Due",
      value: nextDueRow ? formatDateIN(nextDueRow.dueDate) : "All Paid",
      sub: `${paidCount} of ${schedule.length} EMIs collected`,
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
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
                { label: "Dashboard", href: "/dashboard" },
                { label: "Gold Loans", href: "/gold-loans" },
                { label: loan.loanNo },
              ]}
            />
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-extrabold text-white">{loan.loanNo}</h1>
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
            <Link href="/gold-loans">
              <Button
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Gold Loans
              </Button>
            </Link>
            {nextDueRow && (
              <Button
                className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                icon={<Banknote className="h-4 w-4" />}
                onClick={() => openCollectModal(nextDueRow)}
              >
                Collect {nextDueRow.month}
              </Button>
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
                <Badge variant="info">{loan.purity}</Badge>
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
                    <dt className="text-xs text-neutral-500">Gross Weight</dt>
                    <dd className="font-bold text-neutral-900 mt-0.5">{loan.grossWeightGrams} g</dd>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-50 border border-border-light">
                    <dt className="text-xs text-neutral-500">Interest Rate</dt>
                    <dd className="font-bold text-neutral-900 mt-0.5">
                      {monthlyRatePercent}%/mo ({loan.interestRatePA}% P.A.)
                    </dd>
                  </div>
                </div>
              </dl>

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
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                <ShieldCheck className="h-4 w-4 text-amber-700" />
                <span>Repayment Policy</span>
              </div>
              <ul className="space-y-1.5 text-xs text-neutral-700">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>Monthly interest payment mandatory ({monthlyRatePercent}% per month)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>Minimum principal part-payment: {formatINR(loan.minPrincipalRule)}</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>Paying principal lowers next month&apos;s interest automatically</span>
                </li>
              </ul>
            </Card>
          </div>

          <Card className="lg:col-span-2 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border-light">
              <div>
                <h2 className="text-base font-bold text-neutral-900">
                  Full EMI Schedule ({schedule.length} Months)
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Collect monthly interest or interest + principal using the action button on each due month
                </p>
              </div>
              <Badge variant="info">
                {paidCount}/{schedule.length} Paid
              </Badge>
            </div>

            <Table data={schedule} columns={columns} />
          </Card>
        </div>

        {/* Collect Specific Month EMI Payment Modal */}
        <Modal
          isOpen={!!selectedRow}
          onClose={() => setSelectedRow(null)}
          title={selectedRow ? `Collect EMI — ${selectedRow.month}` : "Collect EMI"}
          subtitle={`${loan.loanNo} • ${loan.memberName} (${loan.memberId})`}
          icon={<Banknote className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" disabled={isPaying} onClick={() => setSelectedRow(null)}>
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
                      selectedRow.interestDue +
                        (paymentMode === "interest_plus_principal"
                          ? Math.max(0, Number(principalInput) || 0)
                          : 0)
                    )
                  )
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
                  <span className="font-bold">Due Month:</span> {selectedRow.month} (Due{" "}
                  {formatDateIN(selectedRow.dueDate)})
                </p>
                <p>
                  <span className="font-bold">Monthly Mandatory Interest:</span>{" "}
                  {formatINR(selectedRow.interestDue)} ({monthlyRatePercent}% / month)
                </p>
              </div>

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
                      Pay {formatINR(selectedRow.interestDue)} interest
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode("interest_plus_principal")}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      paymentMode === "interest_plus_principal"
                        ? "bg-blue-50 border-primary-500 text-primary-900"
                        : "bg-white border-border text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    <p className="text-sm font-bold">2. Interest + Principal</p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Principal min {formatINR(loan.minPrincipalRule)}
                    </p>
                  </button>
                </div>
              </div>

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
                    selectedRow.interestDue +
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
                  selectedRow.interestDue +
                  (paymentMode === "interest_plus_principal" ? Math.max(0, Number(principalInput) || 0) : 0)
                }
                direction="in"
              />
            </form>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
}
