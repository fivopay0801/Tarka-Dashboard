"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Banknote, CheckCircle2, ClipboardList, Coins, Download, FileSpreadsheet, FileText, Search, UserCheck } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  BulkGoldLoanPayModal,
  isLoanPayable,
  type BulkLoanActionMode,
} from "@/components/loans/BulkGoldLoanPayModal";
import { Badge, Breadcrumbs, Button, Card, Input, PageLoader, Table, Tabs, useToast } from "@/components/ui";
import type { TableColumn } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import { mapBackendEmployee, mapBackendGoldLoan, tarkaApi } from "@/services/tarkaApi";
import type { EmployeeRecord, GoldLoanRecord } from "@/types";

export default function GoldLoanCollectionsPage() {
  const { user, isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const [loans, setLoans] = useState<GoldLoanRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"ALL" | "OVERDUE" | "REGULAR">("ALL");
  const [cashierFilter, setCashierFilter] = useState<string>("ME");
  const [activeTab, setActiveTab] = useState<"queue" | "history">("queue");
  const [selectedLoanIds, setSelectedLoanIds] = useState<string[]>([]);
  const [bulkPayModalOpen, setBulkPayModalOpen] = useState(false);
  const [bulkPayDefaultMode, setBulkPayDefaultMode] = useState<BulkLoanActionMode>("interest_only");

  const isDirectorOrManager = user?.role === "admin" || user?.role === "branch_manager";

  useEffect(() => {
    let active = true;
    async function loadData() {
      if (!isBackendSession) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [loansRes, empRes] = await Promise.all([
          tarkaApi.getGoldLoans(),
          isDirectorOrManager ? tarkaApi.getEmployees() : Promise.resolve([]),
        ]);
        if (!active) return;
        setLoans(loansRes.map(mapBackendGoldLoan));
        setEmployees(empRes.map(mapBackendEmployee));
      } catch (err) {
        if (active) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load collection queue",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, [isBackendSession, isDirectorOrManager, addToast]);

  const assignedLoans = useMemo(() => {
    return loans.filter((l) => {
      if (!l.assignedCashierId) return false;
      if (l.disbursementStatus !== "disbursed") return false;
      if (l.status === "Closed") return false;
      const paidTime = l.lastPaymentDate ? new Date(l.lastPaymentDate).getTime() : 0;
      const assignTime = l.assignedAt ? new Date(l.assignedAt).getTime() : 0;
      const paidAfterAssign =
        paidTime > 0 && assignTime > 0 && paidTime > assignTime && paidTime <= Date.now();
      if (paidAfterAssign) return false;
      if (!isDirectorOrManager || cashierFilter === "ME") {
        const myNumericId = Number(user?.id);
        if (Number.isFinite(myNumericId) && myNumericId > 0) {
          return l.assignedCashierId === myNumericId;
        }
        return l.assignedCashierName?.toLowerCase() === user?.fullName?.toLowerCase();
      }
      if (cashierFilter !== "ALL") {
        return String(l.assignedCashierId) === cashierFilter;
      }
      return true;
    });
  }, [loans, isDirectorOrManager, cashierFilter, user?.id, user?.fullName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignedLoans.filter((l) => {
      if (filterMode === "OVERDUE" && l.status !== "Overdue") return false;
      if (filterMode === "REGULAR" && l.status === "Overdue") return false;
      if (!q) return true;
      return (
        l.loanNo.toLowerCase().includes(q) ||
        l.memberName.toLowerCase().includes(q) ||
        l.memberId.toLowerCase().includes(q) ||
        (l.assignedCashierName || "").toLowerCase().includes(q)
      );
    }).sort((a, b) => new Date(b.assignedAt || 0).getTime() - new Date(a.assignedAt || 0).getTime());
  }, [assignedLoans, filterMode, search]);

  const historyLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((l) => {
      if (!l.assignedCashierId) return false;
      const paidTime = l.lastPaymentDate ? new Date(l.lastPaymentDate).getTime() : 0;
      const assignTime = l.assignedAt ? new Date(l.assignedAt).getTime() : 0;
      const paidAfterAssign =
        paidTime > 0 && assignTime > 0 && paidTime > assignTime && paidTime <= Date.now();
      if (l.status !== "Closed" && !paidAfterAssign) return false;
      if (!isDirectorOrManager || cashierFilter === "ME") {
        const myNumericId = Number(user?.id);
        const matchesMe =
          Number.isFinite(myNumericId) && myNumericId > 0
            ? l.assignedCashierId === myNumericId
            : l.assignedCashierName?.toLowerCase() === user?.fullName?.toLowerCase();
        if (!matchesMe) return false;
      } else if (cashierFilter !== "ALL" && String(l.assignedCashierId) !== cashierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        l.loanNo.toLowerCase().includes(q) ||
        l.memberName.toLowerCase().includes(q) ||
        l.memberId.toLowerCase().includes(q) ||
        (l.assignedCashierName || "").toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      const timeB = new Date(b.lastPaymentDate || b.assignedAt || 0).getTime();
      const timeA = new Date(a.lastPaymentDate || a.assignedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [loans, isDirectorOrManager, cashierFilter, user?.id, user?.fullName, search]);

  const overdueCount = assignedLoans.filter((l) => l.status === "Overdue").length;
  const totalInterestDue = assignedLoans.reduce((s, l) => s + (l.monthlyInterestDue || 0), 0);

  const payableQueueLoans = filtered.filter(isLoanPayable);
  const selectedQueueLoans = filtered.filter(
    (l) => selectedLoanIds.includes(l.id) && isLoanPayable(l)
  );
  const allQueueSelected =
    payableQueueLoans.length > 0 &&
    payableQueueLoans.every((l) => selectedLoanIds.includes(l.id));

  const toggleQueueSelection = (loanId: string) => {
    setSelectedLoanIds((prev) =>
      prev.includes(loanId) ? prev.filter((id) => id !== loanId) : [...prev, loanId]
    );
  };

  const toggleAllQueue = () => {
    const ids = payableQueueLoans.map((l) => l.id);
    if (allQueueSelected) {
      setSelectedLoanIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedLoanIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleExport = async (format: "pdf" | "excel" | "csv") => {
    const isHistory = activeTab === "history";
    const list = isHistory ? historyLoans : filtered;
    const columns: ExportColumn[] = [
      { header: "Loan No", key: "loanNo" },
      { header: "Member", key: "memberName" },
      { header: "Member ID", key: "memberId" },
      { header: "Assigned Cashier", key: "assignedCashierName" },
      { header: "Collected By", key: "collectedByName" },
      { header: "Assigned By", key: "assignedByName" },
      { header: "Principal Bal.", key: "outstandingPrincipal" },
      { header: "Interest Due", key: "monthlyInterestDue" },
      { header: "Next Due", key: "nextDueDate" },
      { header: "Status", key: "status" },
      { header: "Note", key: "assignmentNote" },
    ];
    const title = isHistory ? "EMI Collection History" : "EMI Collection Queue";
    const filename = isHistory ? "tarka-emi-collection-history" : "tarka-emi-collection-queue";
    const rows = list.map((l) => ({
      loanNo: l.loanNo,
      memberName: l.memberName,
      memberId: l.memberId,
      assignedCashierName: l.assignedCashierName || "—",
      collectedByName: l.assignedCashierName || "—",
      assignedByName: l.assignedByName || "—",
      outstandingPrincipal: l.outstandingPrincipal,
      monthlyInterestDue: l.monthlyInterestDue,
      nextDueDate: l.nextDueDate ? formatDateIN(l.nextDueDate) : "—",
      status: l.status,
      assignmentNote: l.assignmentNote || "—",
    }));
    if (format === "pdf") await exportToPdf(filename, title, columns, rows);
    else if (format === "excel") exportToExcel(filename, title, columns, rows);
    else exportToCsv(filename, columns, rows);
  };

  const columns: TableColumn<GoldLoanRecord>[] = [
    ...(activeTab === "queue"
      ? [
          {
            key: "_select",
            width: "40px",
            header: (
              <input
                type="checkbox"
                aria-label="Select all payable loans"
                checked={allQueueSelected}
                disabled={payableQueueLoans.length === 0}
                onChange={toggleAllQueue}
                className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-40"
              />
            ),
            render: (_: unknown, row: GoldLoanRecord) => {
              const payable = isLoanPayable(row);
              return (
                <input
                  type="checkbox"
                  aria-label={`Select ${row.loanNo}`}
                  checked={selectedLoanIds.includes(row.id)}
                  disabled={!payable}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => toggleQueueSelection(row.id)}
                  className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                />
              );
            },
          } satisfies TableColumn<GoldLoanRecord>,
        ]
      : []),
    {
      key: "loanNo",
      header: t("goldLoans.colLoanKhata", "Loan / Khata No"),
      render: (v, row) => (
        <div>
          <Link href={`/gold-loans/${row.id}`} className="font-bold text-primary-700 hover:underline">
            {String(v)}
          </Link>
          {row.fileNo && (
            <p className="text-[11px] text-neutral-500 mt-0.5">Khata / File: {row.fileNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "memberName",
      header: t("goldLoans.colMember", "Member"),
      render: (v, row) => (
        <div>
          <p className="font-semibold text-neutral-900">{String(v)}</p>
          <p className="text-[11px] text-neutral-500">{row.memberId}</p>
        </div>
      ),
    },
    {
      key: "assignedCashierName",
      header: "Assigned Cashier",
      render: (v, row) => (
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800">
            <UserCheck className="h-3 w-3" />
            {String(v || "—")}
          </span>
          {row.assignedAt && (
            <p className="text-[10px] text-neutral-400 mt-0.5">
              {formatDateIN(row.assignedAt)}
              {row.assignedByName ? ` • By ${row.assignedByName}` : ""}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "assignmentNote",
      header: "Notes",
      render: (v) =>
        v ? (
          <span className="inline-block rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">
            {String(v)}
          </span>
        ) : (
          <span className="text-xs text-neutral-400">—</span>
        ),
    },
    {
      key: "outstandingPrincipal",
      header: t("goldLoans.colPrincipalBal", "Principal Bal."),
      render: (v) => <span className="font-bold text-neutral-900">{formatINR(Number(v))}</span>,
    },
    {
      key: "monthlyInterestDue",
      header: "Interest Due",
      render: (v) => <span className="font-extrabold text-amber-700">{formatINR(Number(v))}</span>,
    },
    {
      key: "status",
      header: t("common.status", "Status"),
      render: (v) => (
        <Badge dot variant={v === "Overdue" ? "error" : v === "Active" ? "success" : "warning"}>
          {String(v)}
        </Badge>
      ),
    },
    ...(activeTab === "history"
      ? [
          {
            key: "lastPaymentDate" as keyof GoldLoanRecord,
            header: "Collected By",
            render: (_: unknown, row: GoldLoanRecord) => (
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  <UserCheck className="h-3 w-3" />
                  {row.assignedCashierName || "—"}
                </span>
                {row.lastPaymentDate && (
                  <p className="text-[10px] text-neutral-400 mt-0.5">
                    {formatDateIN(row.lastPaymentDate)}
                  </p>
                )}
              </div>
            ),
          },
        ]
      : []),
    {
      key: "id",
      header: t("common.actions", "Action"),
      render: (v) =>
        activeTab === "history" ? (
          <Link href={`/gold-loans/${String(v)}`}>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Collected
            </span>
          </Link>
        ) : (
          <Link href={`/gold-loans/${String(v)}`}>
            <Button size="sm" icon={<Banknote className="h-3.5 w-3.5" />}>
              Collect EMI
            </Button>
          </Link>
        ),
    },
  ];

  if (loading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Collection Queue..." />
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
                { label: t("nav.goldLoans", "Gold Loans"), href: "/gold-loans" },
                { label: "EMI Collection Queue" },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">EMI Collection Queue</h1>
            <p className="text-sm text-blue-100">
              Gold loans assigned to cashiers for interest &amp; part-payment collection.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold"
              icon={<FileText className="h-4 w-4" />}
              onClick={() => void handleExport("pdf")}
            >
              Export PDF
            </Button>
            <Button
              size="sm"
              className="bg-emerald-500 text-white hover:bg-emerald-600 font-bold"
              icon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => void handleExport("excel")}
            >
              Export Excel
            </Button>
            <Button
              size="sm"
              className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
              icon={<Download className="h-4 w-4" />}
              onClick={() => void handleExport("csv")}
            >
              Export CSV
            </Button>
            <Link href="/gold-loans">
              <Button size="sm" className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold">
                All Gold Loans
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-blue-200/80 bg-linear-to-br from-blue-50 via-white to-blue-50/70 p-4 shadow-xs">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-primary-700 flex items-center justify-center">
                <ClipboardList className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Assigned Loans</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{assignedLoans.length}</p>
            <p className="text-xs text-neutral-500 mt-1">Active loans in collection queue</p>
          </div>

          <div className="rounded-2xl border border-red-200/80 bg-linear-to-br from-red-50 via-white to-red-50/70 p-4 shadow-xs">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
                <AlertCircle className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Overdue Accounts</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{overdueCount}</p>
            <p className="text-xs text-neutral-500 mt-1">Requires priority follow-up</p>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-linear-to-br from-amber-50 via-white to-orange-50/70 p-4 shadow-xs">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Coins className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">Total Interest Due</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{formatINR(totalInterestDue)}</p>
            <p className="text-xs text-neutral-500 mt-1">Across assigned accounts</p>
          </div>
        </div>

        <Card className="rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex-1">
              <Input
                placeholder="Search by loan no, member name, ID, or note..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            {isDirectorOrManager && (
              <select
                aria-label="Filter by cashier"
                value={cashierFilter}
                onChange={(e) => setCashierFilter(e.target.value)}
                className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold text-neutral-800"
              >
                <option value="ME">Assigned to Me</option>
                <option value="ALL">All Cashiers</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.designation})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "OVERDUE", "REGULAR"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  filterMode === m
                    ? "bg-primary-600 text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                {m === "ALL" ? "All Assigned" : m === "OVERDUE" ? "Overdue Only" : "Regular"}
              </button>
            ))}
          </div>
        </Card>

        <Card className="rounded-2xl">
          {loading ? (
            <p className="py-8 text-center text-sm text-neutral-500">Loading collection queue...</p>
          ) : (
            <Tabs
              activeTab={activeTab}
              onChange={(id) => setActiveTab(id as "queue" | "history")}
              tabs={[
                {
                  id: "queue",
                  label: "Pending Queue",
                  badge: filtered.length,
                  content: (
                    <div className="pt-2 space-y-3">
                      {selectedQueueLoans.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50/70 px-4 py-3">
                          <div className="text-xs">
                            <p className="font-extrabold text-primary-900">
                              {selectedQueueLoans.length} {selectedQueueLoans.length === 1 ? "loan" : "loans"} selected
                            </p>
                            <p className="text-primary-700 mt-0.5">
                              Est. Monthly Interest:{" "}
                              <strong>
                                {formatINR(
                                  selectedQueueLoans.reduce((s, l) => s + (l.monthlyInterestDue || 0), 0)
                                )}
                              </strong>{" "}
                              • Principal:{" "}
                              <strong>
                                {formatINR(
                                  selectedQueueLoans.reduce((s, l) => s + (l.outstandingPrincipal || 0), 0)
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
                              Collect Interest ({selectedQueueLoans.length})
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
                              Part Payment ({selectedQueueLoans.length})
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
                              Foreclose ({selectedQueueLoans.length})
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
                        data={filtered}
                        columns={columns}
                        emptyMessage="No loans assigned for EMI collection yet"
                      />
                    </div>
                  ),
                },
                {
                  id: "history",
                  label: "Collection History",
                  badge: historyLoans.length,
                  content: (
                    <div className="pt-2">
                      <Table
                        data={historyLoans}
                        columns={columns}
                        emptyMessage="No collection history recorded yet"
                      />
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Card>

        <BulkGoldLoanPayModal
          isOpen={bulkPayModalOpen}
          onClose={() => setBulkPayModalOpen(false)}
          loans={selectedQueueLoans}
          defaultMode={bulkPayDefaultMode}
          onCompleted={async () => {
            setSelectedLoanIds([]);
            const loansRes = await tarkaApi.getGoldLoans();
            setLoans(loansRes.map(mapBackendGoldLoan));
          }}
        />
      </div>
    </DashboardLayout>
  );
}
