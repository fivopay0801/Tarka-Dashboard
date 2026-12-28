"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Landmark,
  Megaphone,
  Pencil,
  PieChart,
  Plus,
  Upload,
  User,
  XCircle,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  BulkGoldLoanPayModal,
  isLoanPayable,
  type BulkLoanActionMode,
} from "@/components/loans/BulkGoldLoanPayModal";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  FdCertificateModal,
  PageLoader,
  Input,
  Modal,
  ShareCertificateModal,
  Table,
  Tabs,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { exportFdCertificatePdf, exportShareCertificatePdf } from "@/lib/reportExport";
import {
  mapBackendFd,
  mapBackendGoldLoan,
  mapBackendLedgerEntry,
  mapBackendSharePurchase,
  mapMemberToCustomer,
  tarkaApi,
  type BackendMember,
} from "@/services/tarkaApi";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { CustomerRecord, FixedDepositRecord, GoldLoanRecord, LedgerEntryRecord, SharePurchaseRecord } from "@/types";

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const { isBackendSession, can } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [backendMember, setBackendMember] = useState<BackendMember | null>(null);
  const [backendLedger, setBackendLedger] = useState<LedgerEntryRecord[]>([]);
  const [isLoadingMember, setIsLoadingMember] = useState(true);
  const [isUpdatingKyc, setIsUpdatingKyc] = useState(false);
  const [previewCert, setPreviewCert] = useState<SharePurchaseRecord | null>(null);
  const [previewFd, setPreviewFd] = useState<FixedDepositRecord | null>(null);
  const [selectedLoanIds, setSelectedLoanIds] = useState<string[]>([]);
  const [bulkPayModalOpen, setBulkPayModalOpen] = useState(false);
  const [bulkPayDefaultMode, setBulkPayDefaultMode] = useState<BulkLoanActionMode>("interest_only");

  // Edit Member Profile modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: "",
    mobile: "",
    email: "",
    branch: "",
    address: "",
    referenceMemberNumber: "",
    referencePersonName: "",
  });
  const [isLookingUpRef, setIsLookingUpRef] = useState(false);

  // Upload KYC Documents modal state
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isUploadingDocs, setIsUploadingDocs] = useState(false);
  const [aadharFile, setAadharFile] = useState<File | null>(null);
  const [panFile, setPanFile] = useState<File | null>(null);

  useEffect(() => {
    if (!isBackendSession) {
      setCustomer(null);
      setBackendMember(null);
      setBackendLedger([]);
      setIsLoadingMember(false);
      return;
    }
    let cancelled = false;
    setIsLoadingMember(true);
    Promise.all([
      tarkaApi.getMemberById(params.id),
      tarkaApi.getLedger().catch(() => null),
    ])
      .then(([m, ledgerRes]) => {
        if (!cancelled) {
          setBackendMember(m);
          setCustomer(mapMemberToCustomer(m));
          if (ledgerRes?.entries) {
            setBackendLedger(ledgerRes.entries.map(mapBackendLedgerEntry));
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load member profile",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMember(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, params.id, addToast]);

  const handleKycDecision = async (status: "verified" | "rejected") => {
    if (!isBackendSession || isUpdatingKyc) return;
    setIsUpdatingKyc(true);
    try {
      await tarkaApi.updateMemberKyc(
        params.id,
        status,
        status === "rejected" ? "KYC documents rejected by society reviewer" : undefined
      );
      const refreshed = await tarkaApi.getMemberById(params.id);
      setBackendMember(refreshed);
      setCustomer(mapMemberToCustomer(refreshed));
      addToast({
        type: status === "verified" ? "success" : "info",
        message: `Member KYC marked as ${status}`,
      });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update KYC status",
      });
    } finally {
      setIsUpdatingKyc(false);
    }
  };

  const memberDeposits = useMemo(() => {
    if (!customer || !backendMember?.fixed_deposits) return [];
    return backendMember.fixed_deposits.map((fd) => ({
      ...mapBackendFd(fd),
      memberId: customer.memberId,
      memberName: customer.fullName,
    }));
  }, [backendMember, customer]);

  const memberLoans = useMemo(() => {
    if (!customer || !backendMember?.gold_loans) return [];
    return backendMember.gold_loans.map((g) => ({
      ...mapBackendGoldLoan(g),
      memberId: customer.memberId,
      memberName: customer.fullName,
      phone: customer.phone,
    }));
  }, [backendMember, customer]);

  const payableMemberLoans = useMemo(
    () => memberLoans.filter(isLoanPayable),
    [memberLoans]
  );

  const selectedMemberLoans = useMemo(
    () => payableMemberLoans.filter((l) => selectedLoanIds.includes(l.id)),
    [payableMemberLoans, selectedLoanIds]
  );

  const allMemberLoansSelected =
    payableMemberLoans.length > 0 &&
    payableMemberLoans.every((l) => selectedLoanIds.includes(l.id));

  const toggleMemberLoanSelection = (loanId: string) => {
    setSelectedLoanIds((prev) =>
      prev.includes(loanId) ? prev.filter((id) => id !== loanId) : [...prev, loanId]
    );
  };

  const toggleAllMemberLoans = () => {
    if (allMemberLoansSelected) {
      setSelectedLoanIds([]);
    } else {
      setSelectedLoanIds(payableMemberLoans.map((l) => l.id));
    }
  };

  const memberShares = useMemo(() => {
    if (!customer || !backendMember?.share_purchases) return [];
    return backendMember.share_purchases.map((s) => ({
      ...mapBackendSharePurchase(s),
      memberId: customer.memberId,
      memberName: customer.fullName,
    }));
  }, [backendMember, customer]);

  const memberTransactions = useMemo(() => {
    if (!customer) return [];
    const accountRefs = new Set([
      customer.memberId,
      ...memberDeposits.map((f) => f.fdNumber),
      ...memberLoans.map((l) => l.loanNo),
      ...memberShares.map((s) => s.certificateNo),
    ]);
    return backendLedger.filter(
      (entry) =>
        entry.particulars.toLowerCase().includes(customer.fullName.toLowerCase()) ||
        entry.particulars.includes(customer.memberId) ||
        accountRefs.has(entry.subLedger)
    );
  }, [backendLedger, customer, memberDeposits, memberLoans, memberShares]);

  const txColumns: TableColumn<LedgerEntryRecord>[] = [
    {
      key: "voucherNo",
      header: "Voucher No",
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    { key: "date", header: "Date", render: (v) => formatDateIN(String(v)) },
    { key: "accountHead", header: "Account Head", render: (v) => <span className="font-semibold">{String(v)}</span> },
    { key: "subLedger", header: "Ref ID" },
    { key: "particulars", header: "Particulars" },
    {
      key: "type",
      header: "Type",
      render: (v) => <Badge dot variant={v === "Credit" ? "success" : "warning"}>{String(v)}</Badge>,
    },
    {
      key: "amount",
      header: "Amount",
      render: (v) => <span className="font-extrabold">{formatINR(Number(v))}</span>,
    },
  ];

  const depositColumns: TableColumn<FixedDepositRecord>[] = [
    {
      key: "fdNumber",
      header: "FD Number",
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    { key: "principal", header: "Principal", render: (v) => formatINR(Number(v)) },
    { key: "interestRatePA", header: "Rate (P.A.)", render: (v) => <Badge variant="info">{String(v)}% P.A.</Badge> },
    { key: "tenureMonths", header: "Tenure", render: (v) => `${v} Months` },
    {
      key: "maturityAmount",
      header: "Maturity Value",
      render: (v) => <span className="font-extrabold text-emerald-700">{formatINR(Number(v))}</span>,
    },
    { key: "maturityDate", header: "Maturity Date", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => <Badge dot variant={v === "Active" ? "success" : "info"}>{String(v)}</Badge>,
    },
    {
      key: "id",
      header: "Certificate",
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Preview FD Certificate"
            aria-label={`Preview certificate ${row.fdNumber}`}
            onClick={() => setPreviewFd(row)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Download FD Certificate PDF"
            aria-label={`Download PDF for ${row.fdNumber}`}
            onClick={async () => {
              await exportFdCertificatePdf(row);
              addToast({ type: "success", message: `Downloaded ${row.fdNumber} FD Certificate PDF` });
            }}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  const loanColumns: TableColumn<GoldLoanRecord>[] = [
    {
      key: "_select",
      width: "40px",
      header: (
        <input
          type="checkbox"
          aria-label="Select all payable loans"
          checked={allMemberLoansSelected}
          disabled={payableMemberLoans.length === 0}
          onChange={toggleAllMemberLoans}
          className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-40"
        />
      ),
      render: (_, row) => {
        const payable = isLoanPayable(row);
        return (
          <input
            type="checkbox"
            aria-label={`Select ${row.loanNo}`}
            checked={selectedLoanIds.includes(row.id)}
            disabled={!payable}
            onClick={(e) => e.stopPropagation()}
            onChange={() => toggleMemberLoanSelection(row.id)}
            className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          />
        );
      },
    },
    {
      key: "loanNo",
      header: "Loan No",
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "ornamentSummary",
      header: "Pledged Gold",
      render: (_, row) => (
        <span>
          {row.ornamentSummary} ({row.grossWeightGrams}g • {row.purity})
        </span>
      ),
    },
    { key: "outstandingPrincipal", header: "Outstanding", render: (v) => <span className="font-bold">{formatINR(Number(v))}</span> },
    { key: "interestRatePA", header: "Rate (P.A.)", render: (v) => `${v}% P.A.` },
    { key: "monthlyInterestDue", header: "Monthly Int.", render: (v) => <span className="text-amber-700 font-bold">{formatINR(Number(v))}</span> },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <Badge dot variant={v === "Active" ? "success" : v === "Overdue" ? "error" : "warning"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "Action",
      render: (_, row) => (
        <Link
          href={`/gold-loans/${row.id}`}
          className="px-2.5 py-1 rounded-lg bg-amber-50 text-xs font-bold text-amber-700 hover:bg-amber-100"
        >
          {t("goldLoans.viewEmi", "View / EMI")}
        </Link>
      ),
    },
  ];

  const shareColumns: TableColumn<SharePurchaseRecord>[] = [
    {
      key: "certificateNo",
      header: "Certificate No",
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    { key: "shares", header: t("customers.sharesTab", "Shares") },
    { key: "faceValue", header: "Face Value", render: (v) => formatINR(Number(v)) },
    { key: "totalAmount", header: "Total Amount", render: (v) => <span className="font-extrabold text-emerald-700">{formatINR(Number(v))}</span> },
    { key: "paymentMode", header: "Mode" },
    { key: "purchaseDate", header: "Date", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => <Badge dot variant={v === "Allotted" ? "success" : "warning"}>{String(v)}</Badge>,
    },
    {
      key: "id",
      header: "Certificate",
      render: (_, row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Preview Share Certificate"
            aria-label={`Preview certificate ${row.certificateNo}`}
            onClick={() => setPreviewCert(row)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Download Share Certificate PDF"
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

  const canManageCustomers = can("customers:create");

  const openEditModal = () => {
    if (!customer) return;
    setEditForm({
      fullName: customer.fullName === customer.memberId ? "" : customer.fullName,
      mobile: customer.phone === "—" ? "" : customer.phone.replace(/\D/g, "").slice(-10),
      email: customer.email === "—" ? "" : customer.email,
      branch: customer.branch || "Tarka Urban Co-op Credit Society - Main Branch",
      address: customer.address === "—" ? "" : customer.address,
      referenceMemberNumber: customer.referenceMemberNumber || "",
      referencePersonName: customer.referencePersonName || "",
    });
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBackendSession || isSavingEdit) return;
    const cleanName = editForm.fullName.trim();
    const cleanMobile = editForm.mobile.replace(/\D/g, "");
    if (!cleanName) {
      addToast({ type: "error", message: "Full name is required" });
      return;
    }
    if (cleanMobile.length !== 10) {
      addToast({ type: "error", message: "Mobile number must be exactly 10 digits" });
      return;
    }

    setIsSavingEdit(true);
    try {
      const updated = await tarkaApi.updateMember(params.id, {
        full_name: cleanName,
        mobile: cleanMobile,
        email: editForm.email.trim() || null,
        branch: editForm.branch.trim() || "Tarka Urban Co-op Credit Society - Main Branch",
        address: editForm.address.trim() || null,
        reference_member_number: editForm.referenceMemberNumber.trim() || null,
        reference_person_name: editForm.referencePersonName.trim() || null,
      });
      setBackendMember(updated);
      setCustomer(mapMemberToCustomer(updated));
      setIsEditOpen(false);
      addToast({ type: "success", message: "Member details updated successfully" });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update member details",
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const openDocsModal = () => {
    setAadharFile(null);
    setPanFile(null);
    setIsDocsOpen(true);
  };

  const handleUploadDocuments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBackendSession || isUploadingDocs) return;
    if (!aadharFile && !panFile) {
      addToast({ type: "error", message: "Please select Aadhaar and/or PAN file to upload" });
      return;
    }

    const fd = new FormData();
    if (aadharFile) fd.append("aadhar", aadharFile);
    if (panFile) fd.append("pan", panFile);

    setIsUploadingDocs(true);
    try {
      const updated = await tarkaApi.uploadMemberDocuments(params.id, fd);
      setBackendMember(updated);
      setCustomer(mapMemberToCustomer(updated));
      setAadharFile(null);
      setPanFile(null);
      setIsDocsOpen(false);
      addToast({ type: "success", message: "KYC documents uploaded successfully" });
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to upload KYC documents",
      });
    } finally {
      setIsUploadingDocs(false);
    }
  };

  const totalSharesValue = memberShares.reduce((sum, s) => sum + s.totalAmount, 0);

  if (isLoadingMember) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Member Profile..." />
      </DashboardLayout>
    );
  }

  if (!customer) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Link
            href="/customers"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Members
          </Link>
          <Card className="rounded-2xl p-8 text-center text-sm text-neutral-600">
            Member record not found.
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  const initials = customer.fullName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Header Banner */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-white/20 border border-white/25 text-lg font-extrabold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="space-y-1">
              <Breadcrumbs
                items={[
                  { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                  { label: t("customers.title", "Customers & KYC"), href: "/customers" },
                  { label: customer.memberId },
                ]}
              />
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-extrabold text-white">{customer.fullName}</h1>
                <Badge
                  dot
                  variant={customer.kycStatus === "Verified" ? "success" : customer.kycStatus === "Pending" ? "warning" : "error"}
                >
                  KYC: {customer.kycStatus}
                </Badge>
              </div>
              <p className="text-sm text-blue-100">
                {customer.memberId} • {customer.phone} • Joined {formatDateIN(customer.joinedAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isBackendSession && (
              <>
                <Button
                  size="sm"
                  variant="success"
                  disabled={isUpdatingKyc || customer.kycStatus === "Verified"}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={() => handleKycDecision("verified")}
                >
                  Verify KYC
                </Button>
                {customer.kycStatus !== "Verified" && (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={isUpdatingKyc || customer.kycStatus === "Rejected"}
                    icon={<XCircle className="h-4 w-4" />}
                    onClick={() => handleKycDecision("rejected")}
                  >
                    Reject KYC
                  </Button>
                )}
              </>
            )}
            {can("notifications:publish") && (
              <Link href={`/notifications?memberId=${encodeURIComponent(customer.memberId)}`} className="shrink-0">
                <Button
                  size="sm"
                  className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-xs"
                  icon={<Megaphone className="h-4 w-4" />}
                >
                  Send Notification
                </Button>
              </Link>
            )}
            <Link href="/customers" className="shrink-0">
              <Button
                size="sm"
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Members
              </Button>
            </Link>
          </div>
        </div>

        {/* Tabbed Member 360 View */}
        <Card className="rounded-2xl">
          <Tabs
            defaultTab="basic"
            tabs={[
              {
                id: "basic",
                label: t("customers.basicDetailsTab", "Basic Details"),
                icon: <User className="h-4 w-4" />,
                content: (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2">
                    <div className="rounded-2xl border border-blue-200/70 bg-linear-to-b from-blue-50/50 to-white p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-neutral-900">
                          {t("customers.profileTitle", "Member Profile")}
                        </h2>
                        {isBackendSession && canManageCustomers && (
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<Pencil className="h-3.5 w-3.5" />}
                            onClick={openEditModal}
                          >
                            Edit
                          </Button>
                        )}
                      </div>
                      <dl className="space-y-2.5 text-sm">
                        <div className="flex justify-between gap-2">
                          <dt className="text-neutral-500">Member ID</dt>
                          <dd className="font-mono text-xs font-bold text-primary-700">{customer.memberId}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-neutral-500">Phone</dt>
                          <dd className="font-semibold">{customer.phone}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-neutral-500">Email</dt>
                          <dd className="font-semibold truncate">{customer.email}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-neutral-500">Aadhaar</dt>
                          <dd className="font-mono text-xs font-semibold">{customer.aadhaarMasked}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-neutral-500">PAN</dt>
                          <dd className="font-mono text-xs font-semibold">{customer.panMasked}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-neutral-500">Office</dt>
                          <dd className="font-semibold">{customer.branch}</dd>
                        </div>
                        <div className="pt-2 border-t border-border-light space-y-1">
                          <dt className="text-neutral-500 text-xs">Reference / Introducer</dt>
                          {customer.referencePersonName || customer.referenceMemberNumber ? (
                            <dd className="text-xs font-semibold text-neutral-900">
                              {customer.referenceMemberId ? (
                                <Link
                                  href={`/customers/${customer.referenceMemberId}`}
                                  className="text-primary-700 hover:underline font-bold"
                                >
                                  {customer.referencePersonName || customer.referenceMemberNumber}
                                </Link>
                              ) : (
                                <span>{customer.referencePersonName || "—"}</span>
                              )}
                              {customer.referenceMemberNumber && (
                                <span className="ml-1.5 font-mono text-neutral-500">
                                  ({customer.referenceMemberNumber})
                                </span>
                              )}
                            </dd>
                          ) : (
                            <dd className="text-xs text-neutral-400">—</dd>
                          )}
                        </div>
                        <div className="pt-2 border-t border-border-light">
                          <dt className="text-neutral-500 text-xs">Address</dt>
                          <dd className="font-medium mt-0.5">{customer.address}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="lg:col-span-2 rounded-2xl border border-border-light p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-neutral-900">
                          {t("customers.kycChecklist", "KYC Documents Checklist")}
                        </h2>
                        {isBackendSession && canManageCustomers && (
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<Upload className="h-3.5 w-3.5" />}
                            onClick={openDocsModal}
                          >
                            Upload / Replace Documents
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {[
                          {
                            name: "Aadhaar Document",
                            url: backendMember?.aadhar_url || null,
                            tint: "bg-blue-50/70 border-blue-200/80",
                          },
                          {
                            name: "PAN Card Copy",
                            url: backendMember?.pan_url || null,
                            tint: "bg-violet-50/70 border-violet-200/80",
                          },
                        ].map((doc) => (
                          <div
                            key={doc.name}
                            className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${doc.tint}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center shadow-2xs shrink-0">
                                <FileText className="h-4 w-4 text-primary-700" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-neutral-900 truncate">{doc.name}</p>
                                {doc.url ? (
                                  <a
                                    href={doc.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline"
                                  >
                                    <span>View Uploaded File</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <p className="text-xs text-neutral-500">Not uploaded</p>
                                )}
                              </div>
                            </div>
                            <Badge variant={doc.url ? "success" : "warning"}>
                              {doc.url ? "Uploaded" : "Not Uploaded"}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                id: "transactions",
                label: t("customers.transactionsTab", "Transactions"),
                icon: <ArrowLeftRight className="h-4 w-4" />,
                badge: memberTransactions.length,
                content: (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-neutral-500">
                        Ledger & payment entries linked to {customer.fullName}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge variant="success">
                          Credits:{" "}
                          {formatINR(
                            memberTransactions
                              .filter((x) => x.type === "Credit")
                              .reduce((sum, x) => sum + x.amount, 0)
                          )}
                        </Badge>
                        <Badge variant="warning">
                          Debits:{" "}
                          {formatINR(
                            memberTransactions
                              .filter((x) => x.type === "Debit")
                              .reduce((sum, x) => sum + x.amount, 0)
                          )}
                        </Badge>
                      </div>
                    </div>
                    <Table
                      data={memberTransactions}
                      columns={txColumns}
                      emptyMessage="No transactions recorded for this member yet"
                    />
                  </div>
                ),
              },
              {
                id: "deposits",
                label: t("customers.depositsTab", "Deposits"),
                icon: <Landmark className="h-4 w-4" />,
                badge: memberDeposits.length,
                content: (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-neutral-500">
                        Fixed Deposit (FD) accounts held by {customer.fullName}
                      </p>
                      <Link href="/deposits/add">
                        <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />}>
                          {t("deposits.bookNewFd", "Book New FD")}
                        </Button>
                      </Link>
                    </div>
                    <Table
                      data={memberDeposits}
                      columns={depositColumns}
                      emptyMessage={t("customers.emptyDeposits", "No Fixed Deposits held by this member")}
                    />
                  </div>
                ),
              },
              {
                id: "loans",
                label: t("customers.loansTab", "Loans"),
                icon: <Coins className="h-4 w-4" />,
                badge: memberLoans.length,
                content: (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-neutral-500">
                        Gold Loan accounts & monthly P.A. interest summary for {customer.fullName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {payableMemberLoans.length > 1 && selectedMemberLoans.length === 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={toggleAllMemberLoans}
                          >
                            Select All ({payableMemberLoans.length})
                          </Button>
                        )}
                        <Link href="/gold-loans/apply">
                          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />}>
                            {t("goldLoans.applyGoldLoan", "Apply Gold Loan")}
                          </Button>
                        </Link>
                      </div>
                    </div>
                    {selectedMemberLoans.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50/70 px-4 py-3">
                        <div className="text-xs">
                          <p className="font-extrabold text-primary-900">
                            {selectedMemberLoans.length} {selectedMemberLoans.length === 1 ? "loan" : "loans"} selected
                          </p>
                          <p className="text-primary-700 mt-0.5">
                            Est. Monthly Interest:{" "}
                            <strong>
                              {formatINR(
                                selectedMemberLoans.reduce((s, l) => s + (l.monthlyInterestDue || 0), 0)
                              )}
                            </strong>{" "}
                            • Principal:{" "}
                            <strong>
                              {formatINR(
                                selectedMemberLoans.reduce((s, l) => s + (l.outstandingPrincipal || 0), 0)
                              )}
                            </strong>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            icon={<Banknote className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setBulkPayDefaultMode("interest_only");
                              setBulkPayModalOpen(true);
                            }}
                          >
                            Collect Interest ({selectedMemberLoans.length})
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                            icon={<Coins className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setBulkPayDefaultMode("interest_plus_principal");
                              setBulkPayModalOpen(true);
                            }}
                          >
                            Part Payment ({selectedMemberLoans.length})
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setBulkPayDefaultMode("foreclose");
                              setBulkPayModalOpen(true);
                            }}
                          >
                            Foreclose ({selectedMemberLoans.length})
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedLoanIds([])}
                          >
                            Clear
                          </Button>
                        </div>
                      </div>
                    )}
                    <Table
                      data={memberLoans}
                      columns={loanColumns}
                      emptyMessage={t("customers.emptyLoans", "No Gold Loans held by this member")}
                    />
                  </div>
                ),
              },
              {
                id: "shares",
                label: t("customers.sharesTab", "Shares"),
                icon: <PieChart className="h-4 w-4" />,
                badge: memberShares.length,
                content: (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Badge variant="primary">Shares Held: {customer.sharesCount}</Badge>
                        <Badge variant="success">Total Value: {formatINR(totalSharesValue)}</Badge>
                      </div>
                      <Link href="/shares">
                        <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />}>
                          {t("shares.newSharePurchase", "New Share Purchase")}
                        </Button>
                      </Link>
                    </div>
                    <Table
                      data={memberShares}
                      columns={shareColumns}
                      emptyMessage="No Share Purchases recorded for this member"
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>

        <ShareCertificateModal
          certificate={previewCert}
          onClose={() => setPreviewCert(null)}
          title={t("shares.certPreviewTitle", "Share Certificate Preview")}
        />
        <FdCertificateModal certificate={previewFd} onClose={() => setPreviewFd(null)} />

        {/* Edit Member Profile Modal */}
        <Modal
          isOpen={isEditOpen}
          onClose={() => {
            if (!isSavingEdit) setIsEditOpen(false);
          }}
          title={`Edit Member Details — ${customer.memberId}`}
          subtitle="Update contact information, branch, or residential address"
          icon={<Pencil className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" disabled={isSavingEdit} onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="edit-member-form" loading={isSavingEdit}>
                Save Changes
              </Button>
            </>
          }
        >
          <form id="edit-member-form" onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name *"
                value={editForm.fullName}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                placeholder="Member full name"
                required
              />
              <Input
                label="Mobile Number (10 digits) *"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={editForm.mobile}
                onChange={(e) =>
                  setEditForm({ ...editForm, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })
                }
                placeholder="10-digit mobile"
                required
              />
              <Input
                label="Email Address"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                placeholder="member@example.com"
              />
              <Input
                label="Office / Branch *"
                value={editForm.branch}
                onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                placeholder="Tarka Urban Co-op Credit Society - Main Branch"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="edit-member-address" className="block text-xs font-semibold text-neutral-700">
                Residential Address
              </label>
              <textarea
                id="edit-member-address"
                rows={3}
                value={editForm.address}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                placeholder="Complete residential address"
                className="w-full rounded-xl border border-border bg-white p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end pt-2 border-t border-border-light">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Reference Member ID / Mobile"
                    value={editForm.referenceMemberNumber}
                    onChange={(e) => setEditForm({ ...editForm, referenceMemberNumber: e.target.value })}
                    placeholder="e.g. 1000001"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLookingUpRef || editForm.referenceMemberNumber.trim().length < 3}
                  onClick={async () => {
                    setIsLookingUpRef(true);
                    try {
                      const res = await tarkaApi.lookupReferenceMember(
                        editForm.referenceMemberNumber.trim(),
                        customer.id
                      );
                      if (res.found && res.reference_person_name) {
                        setEditForm((prev) => ({
                          ...prev,
                          referenceMemberNumber: res.reference_member_number || prev.referenceMemberNumber,
                          referencePersonName: res.reference_person_name || prev.referencePersonName,
                        }));
                        addToast({ type: "success", message: `Found member: ${res.reference_person_name}` });
                      } else {
                        addToast({ type: "info", message: "No matching active member found." });
                      }
                    } catch (err) {
                      addToast({ type: "error", message: err instanceof Error ? err.message : "Lookup failed" });
                    } finally {
                      setIsLookingUpRef(false);
                    }
                  }}
                >
                  {isLookingUpRef ? "..." : "Lookup"}
                </Button>
              </div>
              <Input
                label="Reference Person Name"
                value={editForm.referencePersonName}
                onChange={(e) => setEditForm({ ...editForm, referencePersonName: e.target.value })}
                placeholder="Introducer full name"
              />
            </div>
          </form>
        </Modal>

        {/* Upload / Replace KYC Documents Modal */}
        <Modal
          isOpen={isDocsOpen}
          onClose={() => {
            if (!isUploadingDocs) setIsDocsOpen(false);
          }}
          title={`Upload / Replace KYC Documents — ${customer.memberId}`}
          subtitle="Upload Aadhaar and/or PAN card copy (PDF, JPG, PNG)"
          icon={<Upload className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" disabled={isUploadingDocs} onClick={() => setIsDocsOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="upload-docs-form"
                loading={isUploadingDocs}
                disabled={!aadharFile && !panFile}
                icon={<Upload className="h-4 w-4" />}
              >
                Upload Documents
              </Button>
            </>
          }
        >
          <form id="upload-docs-form" onSubmit={handleUploadDocuments} className="space-y-4">
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-900">Aadhaar Document</span>
                <Badge variant={backendMember?.aadhar_url ? "success" : "warning"}>
                  {backendMember?.aadhar_url ? "Currently Uploaded" : "Not Uploaded"}
                </Badge>
              </div>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setAadharFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100 cursor-pointer"
              />
              {aadharFile && (
                <p className="text-[11px] font-semibold text-emerald-700">Selected: {aadharFile.name}</p>
              )}
            </div>

            <div className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-900">PAN Card Copy</span>
                <Badge variant={backendMember?.pan_url ? "success" : "warning"}>
                  {backendMember?.pan_url ? "Currently Uploaded" : "Not Uploaded"}
                </Badge>
              </div>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setPanFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-violet-50 file:text-violet-700 hover:file:bg-violet-100 cursor-pointer"
              />
              {panFile && (
                <p className="text-[11px] font-semibold text-emerald-700">Selected: {panFile.name}</p>
              )}
            </div>
          </form>
        </Modal>

        <BulkGoldLoanPayModal
          isOpen={bulkPayModalOpen}
          onClose={() => setBulkPayModalOpen(false)}
          loans={selectedMemberLoans}
          defaultMode={bulkPayDefaultMode}
          onCompleted={async () => {
            setSelectedLoanIds([]);
            const refreshed = await tarkaApi.getMemberById(params.id);
            setBackendMember(refreshed);
            setCustomer(mapMemberToCustomer(refreshed));
          }}
        />
      </div>
    </DashboardLayout>
  );
}
