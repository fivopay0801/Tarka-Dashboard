"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Search,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, PageLoader, Table, type TableColumn } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from "@/lib/reportExport";
import { formatINR } from "@/lib/utils";
import { tarkaApi } from "@/services/tarkaApi";
import type { AuditLogRecord, AuditLogsResponse } from "@/types";

const PAGE_SIZE = 50;
const REFRESH_INTERVAL_MS = 15_000;

interface LogFilters {
  search: string;
  outcome: "" | "success" | "failure";
  from: string;
  to: string;
}

const EMPTY_FILTERS: LogFilters = { search: "", outcome: "", from: "", to: "" };

const EXPORT_COLUMNS: ExportColumn[] = [
  { header: "Time", key: "time" },
  { header: "Staff member", key: "staff" },
  { header: "Role", key: "role" },
  { header: "Branch", key: "branch" },
  { header: "Activity", key: "activity" },
  { header: "Details", key: "details" },
  { header: "Record", key: "record" },
  { header: "Result", key: "result" },
];

const RESOURCE_LABELS: Record<string, string> = {
  authentication: "Staff account",
  "cash-desk": "Cash desk",
  dividends: "Dividend",
  disbursements: "Loan disbursement",
  employees: "Employee",
  "fd-products": "FD scheme",
  "fixed-deposits": "Fixed deposit",
  "gold-loans": "Gold loan",
  ledger: "Ledger entry",
  members: "Member",
  notifications: "Notification",
  shares: "Share purchase",
};

const FIELD_LABELS: Record<string, string> = {
  account_status: "Account status",
  amount: "Amount",
  branch: "Branch",
  cash_denominations: "Cash counted",
  date: "Date",
  disbursed_amount: "Paid amount",
  fd_product_id: "FD scheme selected",
  financial_year: "Financial year",
  full_name: "Member name",
  interest_rate: "Interest rate",
  is_active: "Account status",
  ledger_category: "Ledger category",
  member_id: "Member ID",
  maturity_date: "Maturity date",
  name: "Name",
  nominee_name: "Nominee",
  payment_details: "Payment details",
  payment_mode: "Payment method",
  payout_type: "Interest payout",
  principal_amount: "Deposit amount",
  processing_fee: "Processing fee",
  quantity: "Number of shares",
  rate_per_gram: "Gold rate",
  requested_amount: "Requested loan amount",
  role: "Role",
  shares: "Number of shares",
  start_date: "Start date",
  status: "Status",
  total_amount: "Total amount",
  type: "Entry type",
};

function getActivityDescription(row: AuditLogRecord): string {
  if (row.event_type === "login") {
    return row.outcome === "success" ? "Signed in" : "Sign-in failed";
  }
  if (row.event_type === "logout") return "Signed out";

  const method = row.action.split(" ", 1)[0].toUpperCase();
  const path = row.resource_path.replace(/^\/api\/v\d+/, "");

  if (path === "/member/send-otp") return "Sent member sign-in code";
  if (path === "/member/verify-otp") return "Verified member sign-in code";
  if (path === "/member/onboard") return "Registered a new member";
  if (path === "/member/profile" && method === "PUT") return "Updated member profile";
  if (method === "POST" && path === "/director/members") return "Added a new member";
  if (/^\/director\/members\/\d+$/.test(path) && ["PUT", "PATCH"].includes(method)) {
    return "Updated member details";
  }
  if (/\/director\/members\/\d+\/kyc$/.test(path)) return "Reviewed member KYC";
  if (/\/director\/members\/\d+\/documents$/.test(path)) return "Updated member documents";
  if (method === "POST" && path === "/director/fixed-deposits") return "Booked a fixed deposit";
  if (/\/director\/fixed-deposits\/\d+\/close$/.test(path)) return "Closed a fixed deposit";
  if (method === "POST" && path === "/director/fd-products") return "Added an FD scheme";
  if (/\/director\/fd-products\/\d+$/.test(path)) return "Updated an FD scheme";
  if (path === "/director/shares/purchase") return "Recorded a share purchase";
  if (/\/director\/gold-loans\/\d+\/pay$/.test(path)) return "Recorded a loan repayment";
  if (/\/director\/gold-loans\/\d+\/review$/.test(path)) return "Reviewed a gold-loan application";
  if (path.endsWith("/topup")) return "Requested a loan top-up";
  if (path.includes("/topups/") && path.endsWith("/review")) return "Reviewed a loan top-up";
  if (path.includes("/director/disbursements/")) return "Recorded a loan disbursement";
  if (path === "/director/gold-loan-config") return "Updated gold-loan rates";
  if (path === "/director/share-config") return "Updated share settings";
  if (path === "/ledger/cash-desk/open") return "Opened the cash desk";
  if (path === "/ledger/cash-desk/close") return "Closed the cash desk";
  if (/\/ledger\/cash-desk\/\d+\/approve$/.test(path)) return "Approved the cash-desk closing";
  if (path === "/ledger" && method === "POST") return "Added a ledger entry";
  if (path === "/employee/create") return "Added a new employee";
  if (/^\/employee\/\d+$/.test(path) && method === "DELETE") return "Deactivated an employee";
  if (path === "/director/notifications") return "Created a notification";
  if (/^\/director\/notifications\/\d+$/.test(path) && method === "PATCH") {
    return "Updated a notification";
  }
  if (path === "/dividends" && method === "POST") return "Created a dividend declaration";

  const resource = RESOURCE_LABELS[row.resource] || "record";
  if (row.event_type === "create") return `Added ${resource.toLowerCase()}`;
  if (row.event_type === "update") return `Updated ${resource.toLowerCase()}`;
  if (row.event_type === "delete") return `Removed ${resource.toLowerCase()}`;
  return `Changed ${resource.toLowerCase()}`;
}

function getRoleLabel(role: string | null): string {
  if (!role) return "Unknown role";
  const knownRoles: Record<string, string> = {
    admin: "Director",
    cashier: "Cashier",
    director: "Director",
    manager: "Society Manager",
  };
  return knownRoles[role.toLowerCase()] ||
    role.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getResourceKey(row: AuditLogRecord): string {
  const path = row.resource_path.replace(/^\/api\/v\d+/, "");
  if (/^\/employee(?:\/|$)/.test(path)) return "employees";
  if (/^\/member(?:\/|$)/.test(path)) return "members";
  return row.resource;
}

function getActivityDetails(row: AuditLogRecord): string {
  const details = row.details || {};
  const detailKeys = new Set(Object.keys(details));
  const values = Object.entries(details).map(([key, value]) => {
    const label = FIELD_LABELS[key] || key.replace(/_/g, " ");
    const displayValue =
      typeof value === "number" && key.includes("amount")
        ? formatINR(value)
        : typeof value === "boolean"
          ? value ? "Active" : "Inactive"
          : String(value).replace(/_/g, " ");
    return `${label}: ${displayValue}`;
  });
  const changedFields = (row.changed_fields || [])
    .filter((key) => !detailKeys.has(key) && key !== "payment_details" && key !== "cash_denominations")
    .map((key) => FIELD_LABELS[key] || key.replace(/_/g, " "))
    .slice(0, 3);
  const parts = [...values, ...changedFields];
  if (parts.length === 0) return "";
  const visibleParts = parts.slice(0, 4);
  if (parts.length > visibleParts.length) {
    visibleParts.push(`+${parts.length - visibleParts.length} more`);
  }
  return visibleParts.join(" · ");
}

function getRecordLabel(row: AuditLogRecord): string {
  const resource = RESOURCE_LABELS[row.resource] || "Record";
  return row.resource_id ? `${resource} #${row.resource_id}` : resource;
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function dateFilterBoundary(value: string, endOfDay: boolean): string | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  return date.toISOString();
}

function getExportRow(row: AuditLogRecord) {
  return {
    time: formatTimestamp(row.created_at || row.createdAt || ""),
    staff: row.actor_name || "Unknown user",
    role: getRoleLabel(row.actor_role),
    branch: row.actor_branch || "",
    activity: getActivityDescription(row),
    details: getActivityDetails(row),
    record: getRecordLabel({ ...row, resource: getResourceKey(row) }),
    result: row.outcome === "success" ? "Success" : "Failed",
  };
}

export default function LogsPage() {
  const { t } = useLanguage();
  const [draftFilters, setDraftFilters] = useState<LogFilters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<LogFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState<AuditLogsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [error, setError] = useState("");

  const getRequestFilters = (activeFilters: LogFilters) => ({
    search: activeFilters.search.trim() || undefined,
    outcome: activeFilters.outcome || undefined,
    from: dateFilterBoundary(activeFilters.from, false),
    to: dateFilterBoundary(activeFilters.to, true),
  });

  const exportLogs = async (format: "csv" | "excel" | "pdf") => {
    setIsExporting(true);
    setIsExportMenuOpen(false);
    setError("");

    try {
      const requestFilters = getRequestFilters(filters);
      const firstPage = await tarkaApi.getAuditLogs({
        page: 1,
        limit: 100,
        ...requestFilters,
      });
      const rows = [...firstPage.rows];

      for (let currentPage = 2; currentPage <= firstPage.pagination.totalPages; currentPage += 1) {
        const pageResult = await tarkaApi.getAuditLogs({
          page: currentPage,
          limit: 100,
          ...requestFilters,
        });
        rows.push(...pageResult.rows);
      }

      const exportRows = rows.map(getExportRow);
      const filename = `staff-activity-${filters.from || "start-any"}-to-${filters.to || "end-any"}`;

      if (format === "csv") {
        exportToCsv(filename, EXPORT_COLUMNS, exportRows);
      } else if (format === "excel") {
        exportToExcel(filename, "Staff Activity", EXPORT_COLUMNS, exportRows);
      } else {
        await exportToPdf(filename, "Staff Activity", EXPORT_COLUMNS, exportRows);
      }
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Unable to export activity logs");
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    let active = true;

    const loadLogs = async (showInitialLoading: boolean) => {
      if (showInitialLoading && !result) setIsLoading(true);
      else setIsRefreshing(true);

      try {
        const nextResult = await tarkaApi.getAuditLogs({
          page,
          limit: PAGE_SIZE,
          ...getRequestFilters(filters),
        });
        if (!active) return;
        setResult(nextResult);
        setError("");
      } catch (loadError) {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : "Unable to load activity logs");
      } finally {
        if (active) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    void loadLogs(true);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadLogs(false);
    }, REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [filters, page, refreshKey]);

  const columns: TableColumn<AuditLogRecord>[] = [
    {
      key: "created_at",
      header: t("logs.colTime", "Time"),
      render: (_, row) => (
        <span className="text-xs tabular-nums">
          {formatTimestamp(row.created_at || row.createdAt || "")}
        </span>
      ),
    },
    {
      key: "actor_name",
      header: t("logs.colStaffMember", "Staff member"),
      render: (_, row) => (
        <div className="min-w-36">
          <p className="font-semibold text-neutral-900">{row.actor_name || "Unknown user"}</p>
          <p className="text-xs text-neutral-500">
            {[row.actor_role ? getRoleLabel(row.actor_role) : "Not signed in", row.actor_branch]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      ),
    },
    {
      key: "action",
      header: t("logs.colActivity", "Activity"),
      render: (_, row) => {
        const details = getActivityDetails(row);
        return (
          <div className="min-w-48 max-w-md whitespace-normal">
            <p className="font-semibold text-neutral-800">{getActivityDescription(row)}</p>
            {details && <p className="mt-1 text-xs text-neutral-500">{details}</p>}
          </div>
        );
      },
    },
    {
      key: "resource",
      header: t("logs.colRecord", "Record"),
      render: (_, row) => {
        const resKey = getResourceKey(row);
        const label = getRecordLabel({ ...row, resource: resKey });
        const href =
          row.resource_id && (resKey === "gold-loans" || resKey === "gold_loans")
            ? `/gold-loans/${row.resource_id}`
            : row.resource_id && (resKey === "members" || resKey === "customers")
            ? `/customers/${row.resource_id}`
            : null;
        return (
          <div className="min-w-40">
            {href ? (
              <a
                href={href}
                className="font-semibold text-primary-700 hover:underline"
              >
                {label} →
              </a>
            ) : (
              <p className="font-medium text-neutral-800">{label}</p>
            )}
          </div>
        );
      },
    },
    {
      key: "outcome",
      header: t("logs.colResult", "Result"),
      render: (_, row) => (
        <div className="space-y-1">
          <Badge variant={row.outcome === "success" ? "success" : "error"} dot>
            {row.outcome === "success" ? "Success" : "Failed"}
          </Badge>
        </div>
      ),
    },
  ];

  const totalPages = Math.max(1, result?.pagination.totalPages || 1);
  const totalRows = result?.pagination.total || 0;

  if (isLoading && !result) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Activity Logs..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <Breadcrumbs items={[{ label: t("logs.staffRbac", "Staff & RBAC") }, { label: t("logs.breadcrumb", "Activity Logs") }]} />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-6 w-6 text-primary-700" />
              <h1 className="text-2xl font-extrabold text-neutral-900">{t("logs.title", "Staff Activity")}</h1>
              <Badge variant="info" dot>{t("logs.live", "Live")}</Badge>
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              {t("logs.subtitle", "See staff sign-ins, sign-outs, and changes made to society records. Updates every 15 seconds.")}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="relative">
              <Button
                variant="outline"
                icon={<Download className="h-4 w-4" />}
                onClick={() => setIsExportMenuOpen((open) => !open)}
                disabled={isLoading || isExporting}
                aria-expanded={isExportMenuOpen}
              >
                {isExporting ? t("logs.exporting", "Exporting…") : t("logs.export", "Export")}
              </Button>
              {isExportMenuOpen && (
                <div className="absolute right-0 z-20 mt-2 w-44 rounded-xl border border-border-light bg-white p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => void exportLogs("pdf")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-50"
                  >
                    Export as PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportLogs("csv")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-50"
                  >
                    Export as CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportLogs("excel")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-50"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Export as Excel
                  </button>
                </div>
              )}
            </div>
            <Button
              variant="outline"
              icon={<RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />}
              onClick={() => setRefreshKey((key) => key + 1)}
              disabled={isLoading || isRefreshing}
            >
              {t("logs.refresh", "Refresh")}
            </Button>
          </div>
        </div>

        <Card padding="sm">
          <form
            className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (draftFilters.from && draftFilters.to && draftFilters.from > draftFilters.to) {
                setError("The start date must be on or before the end date.");
                return;
              }
              setError("");
              setPage(1);
              setFilters({ ...draftFilters });
            }}
          >
            <label className="space-y-1 text-xs font-semibold text-neutral-700">
              {t("logs.search", "Search")}
              <span className="relative block">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="search"
                  value={draftFilters.search}
                  onChange={(event) =>
                    setDraftFilters((current) => ({ ...current, search: event.target.value }))
                  }
                  placeholder={t("logs.searchPlaceholder", "Search staff or activity")}
                  className="h-10 w-full rounded-xl border border-border-light bg-white pl-9 pr-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
                />
              </span>
            </label>
            <label className="space-y-1 text-xs font-semibold text-neutral-700">
              {t("logs.status", "Status")}
              <select
                value={draftFilters.outcome}
                onChange={(event) => {
                  const outcome = event.target.value as LogFilters["outcome"];
                  setDraftFilters((current) => ({ ...current, outcome }));
                  setFilters((current) => ({ ...current, outcome }));
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-border-light bg-white px-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
              >
                <option value="">{t("logs.allResults", "All results")}</option>
                <option value="success">Success</option>
                <option value="failure">Failed</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-neutral-700">
              From
              <input
                type="date"
                value={draftFilters.from}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, from: event.target.value }))
                }
                className="h-10 w-full rounded-xl border border-border-light bg-white px-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-neutral-700">
              To
              <input
                type="date"
                value={draftFilters.to}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, to: event.target.value }))
                }
                className="h-10 w-full rounded-xl border border-border-light bg-white px-3 text-sm font-normal text-neutral-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15"
              />
            </label>
            <div className="flex items-end">
              <Button type="submit" icon={<Search className="h-4 w-4" />} fullWidth>
                Apply filters
              </Button>
            </div>
          </form>
        </Card>

        {error && (
          <div role="alert" className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm text-error-700">
            Activity logs: {error}
          </div>
        )}

        <Card padding="none" className="overflow-hidden">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-neutral-500">Loading activity logs…</div>
          ) : (
            <Table
              data={result?.rows || []}
              columns={columns}
              emptyMessage="No activity matches these filters."
              pageSize={0}
            />
          )}
          <div className="flex flex-col gap-3 border-t border-border-light bg-neutral-50/60 px-4 py-3 text-xs text-neutral-600 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {totalRows.toLocaleString("en-IN")} log{totalRows === 1 ? "" : "s"} · Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={<ChevronLeft className="h-4 w-4" />}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || isLoading}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages || isLoading}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>

        <p className="text-xs text-neutral-500">
          Sensitive information such as passwords, identity documents, and payment account details is never
          shown here.
        </p>
      </div>
    </DashboardLayout>
  );
}
