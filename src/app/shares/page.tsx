"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Download, Eye, Pencil, PieChart, Plus } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { TransactionSuccessAnimation } from "@/components/ui/TransactionSuccessAnimation";
import {
  Badge,
  Breadcrumbs,
  buildPaymentDetailsPayload,
  Button,
  createEmptyDenominations,
  createEmptyPaymentDetails,
  Input,
  isPaymentModeValid,
  Modal,
  PageLoader,
  PAYMENT_MODE_OPTIONS,
  PaymentModeDetailsInput,
  Select,
  ShareCertificateModal,
  Table,
  TrendChartCard,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { exportShareCertificatePdf } from "@/lib/reportExport";
import {
  mapBackendSharePurchase,
  mapMemberToCustomer,
  tarkaApi,
  type BackendTrendPoint,
} from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type {
  CashDenominationsPayload,
  CustomerRecord,
  PaymentDetailsPayload,
  PaymentMode,
  SharePurchaseRecord,
} from "@/types";

const FACE_VALUE_PRESETS = [50, 100, 250, 500, 1000];

export default function SharesPage() {
  const { isBackendSession } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [rows, setRows] = useState<SharePurchaseRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [trendData, setTrendData] = useState<{ weekly: BackendTrendPoint[]; monthly: BackendTrendPoint[] }>({
    weekly: [],
    monthly: [],
  });
  const [defaultFaceValue, setDefaultFaceValue] = useState<number>(100);

  const [isPurchaseOpen, setIsPurchaseOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [successAnim, setSuccessAnim] = useState<{ title: string; amount: string; subtitle: string } | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [cashDeskRequiredBranch, setCashDeskRequiredBranch] = useState("");
  const [isEditFaceOpen, setIsEditFaceOpen] = useState(false);
  const [faceValueDraft, setFaceValueDraft] = useState<string>("100");
  const [previewCert, setPreviewCert] = useState<SharePurchaseRecord | null>(null);

  const [memberId, setMemberId] = useState("");
  const [shareQty, setShareQty] = useState("10");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("Cash");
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
    Promise.all([
      tarkaApi.getSharePurchases(),
      tarkaApi.getShareConfig(),
      tarkaApi.getMembers().catch(() => null),
      tarkaApi.getAnalyticsTrends("shares").catch(() => null),
    ])
      .then(([purchases, config, memberRows, trends]) => {
        if (cancelled) return;
        setRows(purchases.map(mapBackendSharePurchase));
        if (config?.price_per_share) {
          setDefaultFaceValue(Number(config.price_per_share));
          setFaceValueDraft(String(config.price_per_share));
        }
        if (memberRows && memberRows.length > 0) {
          const mappedMembers = memberRows.map(mapMemberToCustomer);
          setCustomers(mappedMembers);
          setMemberId((prev) =>
            mappedMembers.some((m) => m.memberId === prev) ? prev : mappedMembers[0].memberId
          );
        }
        if (trends) setTrendData({ weekly: trends.weekly, monthly: trends.monthly });
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load shares from backend",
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

  const openEditFaceModal = () => {
    setFaceValueDraft(String(defaultFaceValue));
    setIsEditFaceOpen(true);
  };

  const openNewPurchaseModal = () => {
    setCashDenominations(createEmptyDenominations());
    setPaymentDetails(createEmptyPaymentDetails());
    setCashDeskRequiredBranch("");
    setIsPurchaseOpen(true);
  };

  const handleSaveFaceValue = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextVal = Number(faceValueDraft);
    if (!Number.isFinite(nextVal) || nextVal < 1) {
      addToast({ type: "error", message: "Please enter a valid share face value (minimum ₹1)" });
      return;
    }

    if (isBackendSession) {
      try {
        const updated = await tarkaApi.updateShareConfig(nextVal);
        setDefaultFaceValue(Number(updated.price_per_share));
        setIsEditFaceOpen(false);
        addToast({ type: "success", message: `Share face value updated to ${formatINR(updated.price_per_share)}` });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to update share price",
        });
      }
      return;
    }

    setDefaultFaceValue(nextVal);
    setIsEditFaceOpen(false);
    addToast({ type: "success", message: `Share face value updated to ${formatINR(nextVal)}` });
  };

  const handleAddShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPurchasing) return;
    const qty = Math.max(1, Number(shareQty) || 1);

    if (isBackendSession) {
      if (!memberId) {
        addToast({ type: "error", message: "Please select a member" });
        return;
      }
      const sharePayable = Math.round(qty * defaultFaceValue);
      if (!isPaymentModeValid(paymentMode, paymentDetails, cashDenominations, sharePayable)) {
        addToast({
          type: "error",
          message:
            paymentMode === "Cash"
              ? `Cash denominations total (${formatINR(cashDenominations.total)}) must match payable amount (${formatINR(sharePayable)})`
              : `Please complete all required ${paymentMode} payment details`,
        });
        return;
      }
      setIsPurchasing(true);
      try {
        const created = await tarkaApi.purchaseShares({
          member_id: memberId,
          quantity: qty,
          payment_mode: paymentMode,
          cash_denominations: paymentMode === "Cash" ? cashDenominations : undefined,
          payment_details: buildPaymentDetailsPayload(paymentMode, paymentDetails),
        });
        const mapped = mapBackendSharePurchase(created);
        setRows((prev) => [mapped, ...prev]);
        setCashDenominations(createEmptyDenominations());
        setPaymentDetails(createEmptyPaymentDetails());
        setCashDeskRequiredBranch("");
        setIsPurchaseOpen(false);
        setSuccessAnim({
          title: t("shares.newSharePurchase", "New Share Purchase"),
          amount: formatINR(mapped.totalAmount),
          subtitle: `${qty} shares • ${mapped.certificateNo} • ${mapped.memberName}`,
        });
        addToast({
          type: "success",
          message: `Allotted ${qty} shares (${mapped.certificateNo}) to ${mapped.memberName}`,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to purchase shares";
        const cashDeskMatch = message.match(
          /^Open the (.+) Cash Desk before recording a cash transaction$/
        );
        if (cashDeskMatch) {
          setCashDeskRequiredBranch(cashDeskMatch[1]);
          addToast({
            type: "error",
            message: `Open the ${cashDeskMatch[1]} Cash Desk, then retry the purchase.`,
          });
        } else {
          addToast({ type: "error", message });
        }
      } finally {
        setIsPurchasing(false);
      }
      return;
    }

    const customer = customers.find((c) => c.memberId === memberId) || customers[0];
    if (!customer) {
      addToast({ type: "error", message: "Please select a member" });
      return;
    }
    const created: SharePurchaseRecord = {
      id: `shr-${Date.now()}`,
      certificateNo: `SH-2026-0${rows.length + 895}`,
      memberId: customer.memberId,
      memberName: customer.fullName,
      shares: qty,
      faceValue: defaultFaceValue,
      totalAmount: qty * defaultFaceValue,
      purchaseDate: new Date().toISOString().slice(0, 10),
      paymentMode,
      status: "Allotted",
    };
    setRows([created, ...rows]);
    setIsPurchaseOpen(false);
    addToast({ type: "success", message: `Share purchase recorded for ${customer.fullName}` });
  };

  const columns: TableColumn<SharePurchaseRecord>[] = [
    {
      key: "certificateNo",
      header: "Certificate No",
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    { key: "memberId", header: "Member ID" },
    { key: "memberName", header: "Member Name", sortable: true, render: (v) => <span className="font-bold">{String(v)}</span> },
    { key: "shares", header: "Shares" },
    { key: "faceValue", header: "Face Value", render: (v) => formatINR(Number(v)) },
    {
      key: "totalAmount",
      header: "Total Amount",
      render: (v) => <span className="font-extrabold text-emerald-700">{formatINR(Number(v))}</span>,
    },
    { key: "paymentMode", header: "Mode" },
    { key: "purchaseDate", header: "Date", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <Badge dot variant={v === "Allotted" ? "success" : "warning"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "Certificate",
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title={t("shares.preview", "Preview")}
            aria-label={`Preview certificate ${row.certificateNo}`}
            onClick={() => setPreviewCert(row)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Download Certificate PDF"
            aria-label={`Download PDF for ${row.certificateNo}`}
            onClick={async () => {
              await exportShareCertificatePdf(row);
              addToast({ type: "success", message: `Downloaded ${row.certificateNo} PDF` });
            }}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Share Purchases..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("shares.title", "Share Purchase") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("shares.title", "Share Purchase")}</h1>
            <p className="text-sm text-blue-100">
              {t("shares.subtitle", "Society share capital allotment, register, and certificate preview UI.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
              icon={<Pencil className="h-4 w-4" />}
              onClick={openEditFaceModal}
            >
              Update Share Face Value
            </Button>
            <Button
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={openNewPurchaseModal}
            >
              {t("shares.newSharePurchase", "New Share Purchase")}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* KPI 1 */}
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-violet-100 text-violet-700">
                <PieChart className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">
                {t("shares.totalShareCapital", "Total Share Capital")}
              </p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">
              {formatINR(rows.reduce((sum, r) => sum + r.totalAmount, 0))}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              {t("shares.totalShareCapitalSub", "Paid-up member shares")}
            </p>
          </div>

          {/* KPI 2: Face Value Per Share */}
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-100 text-blue-700">
                <Award className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">
                {t("shares.faceValuePerShare", "Face Value Per Share")}
              </p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{formatINR(defaultFaceValue)}</p>
            <p className="text-xs text-neutral-500 mt-1">
              {t("shares.faceValueSub", "Standard society share unit")}
            </p>
          </div>

          {/* KPI 3 */}
          <div className="rounded-2xl border p-4 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">
                {t("shares.allotmentsLogged", "Allotments Logged")}
              </p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{rows.length}</p>
            <p className="text-xs text-neutral-500 mt-1">
              {t("shares.allotmentsSub", "Issued share certificates")}
            </p>
          </div>
        </div>

        <TrendChartCard
          title="Share Capital Mobilization (₹)"
          subtitle="Track share allotments and capital growth by week or month"
          weeklyData={trendData.weekly}
          monthlyData={trendData.monthly}
          primaryLabel="Share Capital (₹L)"
          primaryColor="#7C3AED"
          valuePrefix="₹"
          valueSuffix=""
          icon={<PieChart className="h-4 w-4" />}
          iconBgClass="bg-violet-50 text-violet-700"
        />

        <Table data={rows} columns={columns} />

        {/* Edit Share Face Value Modal */}
        <Modal
          isOpen={isEditFaceOpen}
          onClose={() => setIsEditFaceOpen(false)}
          title="Edit Share Face Value"
          subtitle="Set the unit value per share for new member share allotments"
          icon={<Pencil className="h-5 w-5" />}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsEditFaceOpen(false)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button type="submit" form="edit-face-value-form">
                {t("common.save", "Save")}
              </Button>
            </>
          }
        >
          <form id="edit-face-value-form" onSubmit={handleSaveFaceValue} className="space-y-4">
            <Input
              label="Face Value Per Share (₹)"
              type="number"
              min={1}
              value={faceValueDraft}
              onChange={(e) => setFaceValueDraft(e.target.value)}
              helperText="Applies as the default unit value for new share purchases."
              required
            />
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-neutral-600">Quick Presets</p>
              <div className="flex flex-wrap gap-2">
                {FACE_VALUE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFaceValueDraft(String(preset))}
                    className={`px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      Number(faceValueDraft) === preset
                        ? "bg-blue-50 border-primary-600 text-primary-700"
                        : "bg-white border-border text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    {formatINR(preset)}
                  </button>
                ))}
              </div>
            </div>
          </form>
        </Modal>

        {/* New Share Purchase Modal */}
        <Modal
          isOpen={isPurchaseOpen}
          onClose={() => setIsPurchaseOpen(false)}
          title={t("shares.newSharePurchase", "New Share Purchase")}
          subtitle={t("shares.modalSubtitle", "Allot new society shares to a registered member")}
          icon={<PieChart className="h-5 w-5" />}
          size="lg"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsPurchaseOpen(false)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="submit"
                form="share-purchase-form"
                disabled={
                  isPurchasing ||
                  !memberId ||
                  (Number(shareQty) || 0) <= 0 ||
                  !isPaymentModeValid(
                    paymentMode,
                    paymentDetails,
                    cashDenominations,
                    Math.round((Number(shareQty) || 0) * defaultFaceValue)
                  )
                }
              >
                {isPurchasing
                  ? t("shares.allotting", "Allotting...")
                  : t("shares.confirmPurchase", "Confirm Purchase")}
              </Button>
            </>
          }
        >
          <form id="share-purchase-form" onSubmit={handleAddShare} className="space-y-4">
            <Select
              label={t("shares.selectMember", "Select Member")}
              searchable
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              options={customers.map((c) => ({
                label: `${c.fullName} (${c.memberId})`,
                value: c.memberId,
              }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={t("shares.numberOfShares", "Number of Shares")}
                type="number"
                min={1}
                value={shareQty}
                onChange={(e) => setShareQty(e.target.value)}
              />
              <Input
                label={t("shares.faceValuePerShare", "Face Value Per Share")}
                value={formatINR(defaultFaceValue)}
                disabled
                helperText={`(${t("shares.faceValuePerShare", "Face Value Per Share")})`}
              />
            </div>
            <Select
              label={t("shares.paymentMode", "Payment Mode")}
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              options={PAYMENT_MODE_OPTIONS}
            />
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-800">
              {t("shares.previewTotalPayable", "Preview Total Payable:")} {formatINR((Number(shareQty) || 0) * defaultFaceValue)}
            </div>
            <PaymentModeDetailsInput
              mode={paymentMode}
              value={paymentDetails}
              onChange={setPaymentDetails}
              cashDenominations={cashDenominations}
              onCashDenominationsChange={setCashDenominations}
              targetAmount={(Number(shareQty) || 0) * defaultFaceValue}
              direction="in"
            />
            {cashDeskRequiredBranch && paymentMode === "Cash" && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <p>
                  The <strong>{cashDeskRequiredBranch}</strong> Cash Desk is not open. Open it in
                  the new tab, count the drawer, then return here and confirm the purchase again.
                </p>
                <a
                  href={`/cash-desk?branch=${encodeURIComponent(cashDeskRequiredBranch)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-900 px-3 py-2 text-xs font-bold text-white hover:bg-amber-800"
                >
                  Open Cash Desk
                </a>
              </div>
            )}
          </form>
        </Modal>

        <ShareCertificateModal
          certificate={previewCert}
          onClose={() => setPreviewCert(null)}
          title={t("shares.certPreviewTitle", "Share Certificate Preview")}
        />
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
