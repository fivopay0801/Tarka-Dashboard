import type { ExportColumn } from "@/lib/reportExport";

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
    recordCount: 0,
    highlightLabel: "Verified KYC",
    highlightValue: "—",
  },
  {
    id: "shares",
    title: "Share Purchase Report",
    subtitle: "Share certificates, units, and allotted amounts",
    iconBg: "bg-purple-50 text-purple-700",
    recordCount: 0,
    highlightLabel: "Total Allotted",
    highlightValue: "—",
  },
  {
    id: "fd",
    title: "Fixed Deposits (FD) Report",
    subtitle: "Active and matured society fixed deposits",
    iconBg: "bg-indigo-50 text-indigo-700",
    recordCount: 0,
    highlightLabel: "Total Principal",
    highlightValue: "—",
  },
  {
    id: "gold",
    title: "Gold Loans Report",
    subtitle: "Pledged gold loans, balances & monthly interest",
    iconBg: "bg-amber-50 text-amber-700",
    recordCount: 0,
    highlightLabel: "Outstanding",
    highlightValue: "—",
  },
  {
    id: "ledger",
    title: "Ledger Summary Report",
    subtitle: "Account inflows, payouts, and voucher log",
    iconBg: "bg-emerald-50 text-emerald-700",
    recordCount: 0,
    highlightLabel: "Money In",
    highlightValue: "—",
  },
];

export function buildReportExportPayload(
  reportType: ReportTypeId,
  rowsInput: Array<Record<string, unknown>>
): {
  filename: string;
  title: string;
  columns: ExportColumn[];
  rows: Array<Record<string, unknown>>;
} {
  const rows = rowsInput.map((r) => ({ ...r }));
  switch (reportType) {
    case "shares":
      return {
        filename: "tarka-share-purchase-report",
        title: "Share Purchase Register Report",
        columns: [
          { header: "Certificate", key: "certificateNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Member Name", key: "memberName" },
          { header: "Number of Shares", key: "shares" },
          { header: "Price per Share", key: "faceValue" },
          { header: "Total Amount", key: "totalAmount" },
          { header: "Purchase Date", key: "purchaseDate" },
          { header: "Payment Method", key: "paymentMode" },
          { header: "Status", key: "status" },
        ],
        rows,
      };
    case "fd":
      return {
        filename: "tarka-fd-report",
        title: "Fixed Deposit Portfolio Report",
        columns: [
          { header: "FD No", key: "fdNumber" },
          { header: "Member ID", key: "memberId" },
          { header: "Member Name", key: "memberName" },
          { header: "Principal", key: "principal" },
          { header: "Interest Rate % P.A.", key: "interestRatePA" },
          { header: "Tenure (Months)", key: "tenureMonths" },
          { header: "Maturity Amount", key: "maturityAmount" },
          { header: "Start Date", key: "startDate" },
          { header: "Maturity Date", key: "maturityDate" },
          { header: "Status", key: "status" },
        ],
        rows,
      };
    case "gold":
      return {
        filename: "tarka-gold-loan-report",
        title: "Gold Loan Register Report",
        columns: [
          { header: "Loan No", key: "loanNo" },
          { header: "Member ID", key: "memberId" },
          { header: "Member Name", key: "memberName" },
          { header: "Pledged Item", key: "ornamentSummary" },
          { header: "Purity", key: "purity" },
          { header: "Weight (g)", key: "grossWeightGrams" },
          { header: "Sanctioned Amount", key: "sanctionedAmount" },
          { header: "Outstanding", key: "outstandingPrincipal" },
          { header: "Rate % P.A.", key: "interestRatePA" },
          { header: "Monthly Interest Due", key: "monthlyInterestDue" },
          { header: "Next Due Date", key: "nextDueDate" },
          { header: "Status", key: "status" },
        ],
        rows,
      };
    case "ledger":
      return {
        filename: "tarka-ledger-report",
        title: "General Ledger Summary Report",
        columns: [
          { header: "Voucher", key: "voucherNo" },
          { header: "Date", key: "date" },
          { header: "Category", key: "ledgerCategory" },
          { header: "Account Head", key: "accountHead" },
          { header: "Sub-ledger", key: "subLedger" },
          { header: "Particulars", key: "particulars" },
          { header: "Direction", key: "type" },
          { header: "Amount", key: "amount" },
          { header: "Branch", key: "branch" },
        ],
        rows,
      };
    default:
      return {
        filename: "tarka-customer-kyc-report",
        title: "Customer & KYC Compliance Report",
        columns: [
          { header: "Member ID", key: "memberId" },
          { header: "Full Name", key: "fullName" },
          { header: "Phone", key: "phone" },
          { header: "Email", key: "email" },
          { header: "Branch", key: "branch" },
          { header: "Member Since", key: "joinedAt" },
          { header: "KYC Status", key: "kycStatus" },
          { header: "Account Status", key: "accountStatus" },
          { header: "Aadhaar Document", key: "aadhaarMasked" },
          { header: "PAN Document", key: "panMasked" },
        ],
        rows,
      };
  }
}
