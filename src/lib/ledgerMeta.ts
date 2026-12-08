import type { LedgerCategory } from "@/types";

export type LedgerTileId = "all" | "denominations" | LedgerCategory;

export interface LedgerTileMeta {
  id: LedgerTileId;
  title: string;
  subtitle: string;
  iconBg: string;
}

export const LEDGER_TILES: LedgerTileMeta[] = [
  {
    id: "all",
    title: "All Accounts (Complete Book)",
    subtitle: "View every voucher across the society",
    iconBg: "bg-blue-50 text-primary-700",
  },
  {
    id: "denominations",
    title: "Cash Denominations Book",
    subtitle: "Branch cash receipts, payouts & note counts",
    iconBg: "bg-teal-50 text-teal-700",
  },
  {
    id: "gold_loan",
    title: "Gold Loan Book",
    subtitle: "Loans given & monthly interest collected",
    iconBg: "bg-amber-50 text-amber-700",
  },
  {
    id: "fixed_deposit",
    title: "Fixed Deposit (FD) Book",
    subtitle: "Member FD deposits & interest payouts",
    iconBg: "bg-indigo-50 text-indigo-700",
  },
  {
    id: "share_capital",
    title: "Share Capital Book",
    subtitle: "Member share purchases & capital",
    iconBg: "bg-purple-50 text-purple-700",
  },
  {
    id: "cash_bank",
    title: "Cash & Bank Book",
    subtitle: "Counter cash, bank & NEFT transfers",
    iconBg: "bg-emerald-50 text-emerald-700",
  },
  {
    id: "income_expense",
    title: "Fees & Expenses Book",
    subtitle: "Processing fees & daily branch costs",
    iconBg: "bg-slate-100 text-slate-700",
  },
];

export const CATEGORY_LABEL_MAP: Record<LedgerCategory, string> = {
  gold_loan: "Gold Loan Book",
  fixed_deposit: "Fixed Deposit (FD) Book",
  share_capital: "Share Capital Book",
  cash_bank: "Cash & Bank Book",
  income_expense: "Fees & Expenses Book",
};

export const ACCOUNT_HEAD_OPTIONS: Record<LedgerCategory, string[]> = {
  gold_loan: ["Gold Loan Interest Income", "Gold Loan Principal Disbursed", "Gold Loan Principal Recovery"],
  fixed_deposit: ["Fixed Deposit Mobilization", "Fixed Deposit Interest Payout", "Fixed Deposit Maturity Closure"],
  share_capital: ["Share Capital A/c", "Share Dividend Payout"],
  cash_bank: ["Cash in Hand", "Society Bank Current A/c", "UPI / NEFT Clearing A/c"],
  income_expense: ["Gold Valuation & Processing Fee", "Society Operating Expenses", "Appraiser & Misc Charges"],
};

export function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getPresetRange(preset: "all" | "today" | "7d" | "month"): { from: string; to: string } {
  if (preset === "all") return { from: "", to: "" };
  const now = new Date();
  const endStr = toIsoDate(now);
  if (preset === "today") return { from: endStr, to: endStr };
  if (preset === "7d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { from: toIsoDate(start), to: endStr };
  }
  return { from: `${endStr.slice(0, 8)}01`, to: endStr };
}
