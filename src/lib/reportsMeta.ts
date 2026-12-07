import {
  MOCK_CUSTOMERS,
  MOCK_FDS,
  MOCK_GOLD_LOANS,
  MOCK_LEDGER,
  MOCK_SHARES,
} from "@/lib/mockData";
import type { ExportColumn } from "@/lib/reportExport";
import { formatINR } from "@/lib/utils";

export type ReportTypeId = "kyc" | "shares" | "fd" | "gold" | "ledger";

export interface ReportTileMeta {
  id: ReportTypeId;
  title: string;
  subtitle: string;
  iconBg: string;
  recordCount: number;
  highlightLabel: string;
  highlightValue: string;
}

export const REPORT_TILES: ReportTileMeta[] = [
  {
    id: "kyc",
    title: "Customer & KYC Report",
    subtitle: "Member directory and KYC verification status",
    iconBg: "bg-blue-50 text-primary-700",
    recordCount: MOCK_CUSTOMERS.length,
    highlightLabel: "Verified KYC",
    highlightValue: `${MOCK_CUSTOMERS.filter((c) => c.kycStatus === "Verified").length} of ${MOCK_CUSTOMERS.length}`,
  },
  {
    id: "shares",
    title: "Share Purchase Report",
    subtitle: "Share certificates, units, and allotted amounts",
    iconBg: "bg-purple-50 text-purple-700",
    recordCount: MOCK_SHARES.length,
    highlightLabel: "Total Allotted",
    highlightValue: formatINR(MOCK_SHARES.reduce((s, r) => s + r.totalAmount, 0)),
  },
  {
    id: "fd",
    title: "Fixed Deposits (FD) Report",
    subtitle: "Active and matured society fixed deposits",
    iconBg: "bg-indigo-50 text-indigo-700",
    recordCount: MOCK_FDS.length,
    highlightLabel: "Total Principal",
    highlightValue: formatINR(MOCK_FDS.reduce((s, r) => s + r.principal, 0)),
  },
  {
    id: "gold",
    title: "Gold Loans Report",
    subtitle: "Pledged gold loans, balances & monthly interest",
    iconBg: "bg-amber-50 text-amber-700",
    recordCount: MOCK_GOLD_LOANS.length,
    highlightLabel: "Outstanding",
    highlightValue: formatINR(MOCK_GOLD_LOANS.reduce((s, r) => s + r.outstandingPrincipal, 0)),
  },
  {
    id: "ledger",
    title: "Ledger Summary Report",
    subtitle: "Account inflows, payouts, and voucher log",
    iconBg: "bg-emerald-50 text-emerald-700",
    recordCount: MOCK_LEDGER.length,
    highlightLabel: "Money In",
    highlightValue: formatINR(
      MOCK_LEDGER.filter((r) => r.type === "Credit").reduce((s, r) => s + r.amount, 0)
    ),
  },
];

export function getReportExportPayload(reportType: ReportTypeId): {
  filename: string;
  title: string;
  columns: ExportColumn[];
  rows: Array<Record<string, unknown>>;
} {
  switch (reportType) {
    case "shares":
      return {
        filename: "tarka-share-purchase-report",
        title: "Share Purchase Register Report",
        columns: [
          { header: "Certificate", key: "certificateNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Member Name", key: "memberName" },
          { header: "Shares", key: "shares" },
          { header: "Total Amount", key: "totalAmount" },
          { header: "Status", key: "status" },
        ],
        rows: MOCK_SHARES.map((r) => ({ ...r })),
      };
    case "fd":
      return {
        filename: "tarka-fd-report",
        title: "Fixed Deposit Portfolio Report",
        columns: [
          { header: "FD No", key: "fdNumber" },
          { header: "Member", key: "memberName" },
          { header: "Principal", key: "principal" },
          { header: "Rate % P.A.", key: "interestRatePA" },
          { header: "Maturity Date", key: "maturityDate" },
          { header: "Status", key: "status" },
        ],
        rows: MOCK_FDS.map((r) => ({ ...r })),
      };
    case "gold":
      return {
        filename: "tarka-gold-loan-report",
        title: "Gold Loan Register Report",
        columns: [
          { header: "Loan No", key: "loanNo" },
          { header: "Member", key: "memberName" },
          { header: "Purity", key: "purity" },
          { header: "Weight (g)", key: "grossWeightGrams" },
          { header: "Outstanding", key: "outstandingPrincipal" },
          { header: "Rate % P.A.", key: "interestRatePA" },
          { header: "Status", key: "status" },
        ],
        rows: MOCK_GOLD_LOANS.map((r) => ({ ...r })),
      };
    case "ledger":
      return {
        filename: "tarka-ledger-report",
        title: "General Ledger Summary Report",
        columns: [
          { header: "Voucher", key: "voucherNo" },
          { header: "Date", key: "date" },
          { header: "Account Head", key: "accountHead" },
          { header: "Type", key: "type" },
          { header: "Amount", key: "amount" },
        ],
        rows: MOCK_LEDGER.map((r) => ({ ...r })),
      };
    default:
      return {
        filename: "tarka-customer-kyc-report",
        title: "Customer & KYC Compliance Report",
        columns: [
          { header: "Member ID", key: "memberId" },
          { header: "Full Name", key: "fullName" },
          { header: "Phone", key: "phone" },
          { header: "KYC Status", key: "kycStatus" },
        ],
        rows: MOCK_CUSTOMERS.map((r) => ({ ...r })),
      };
  }
}
