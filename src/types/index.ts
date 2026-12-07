export type BuiltInRole = "admin" | "branch_manager" | "cashier";

export type ActiveRole = BuiltInRole | (string & {});

export type FutureRole = "loan_officer" | "accountant" | "customer_service";

export type RoleId = ActiveRole | FutureRole;

export type Permission =
  | "dashboard:view"
  | "customers:view"
  | "customers:create"
  | "shares:view"
  | "shares:create"
  | "deposits:view"
  | "deposits:create"
  | "gold_loans:view"
  | "gold_loans:create"
  | "gold_loans:emi"
  | "disbursements:view"
  | "disbursements:process"
  | "ledger:view"
  | "ledger:entry"
  | "reports:view"
  | "exports:download"
  | "employees:view"
  | "employees:create"
  | "notifications:view"
  | "notifications:publish"
  | "rbac:view";

export interface AuthUser {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  role: ActiveRole;
  designation: string;
  branchName: string;
}

export interface CustomerRecord {
  id: string;
  memberId: string;
  fullName: string;
  phone: string;
  email: string;
  branch: string;
  kycStatus: "Verified" | "Pending" | "Rejected";
  aadhaarMasked: string;
  panMasked: string;
  accountStatus: "Active" | "Inactive";
  sharesCount: number;
  fdCount: number;
  goldLoanCount: number;
  joinedAt: string;
  address: string;
}

export interface SharePurchaseRecord {
  id: string;
  certificateNo: string;
  memberId: string;
  memberName: string;
  shares: number;
  faceValue: number;
  totalAmount: number;
  purchaseDate: string;
  paymentMode: "Cash" | "UPI" | "Bank Transfer";
  status: "Allotted" | "Pending Approval";
}

export interface FixedDepositRecord {
  id: string;
  fdNumber: string;
  memberId: string;
  memberName: string;
  principal: number;
  interestRatePA: number;
  tenureMonths: number;
  maturityAmount: number;
  startDate: string;
  maturityDate: string;
  status: "Active" | "Matured" | "Premature Closed";
}

export interface FdProductRecord {
  id: string;
  code: string;
  name: string;
  interestRatePA: number;
  minAmount: number;
  maxAmount: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  payoutMode: "At Maturity" | "Monthly" | "Quarterly" | "All Modes";
  status: "Active" | "Inactive";
}

export interface GoldLoanProductRecord {
  id: string;
  code: string;
  name: string;
  interestRatePA: number;
  penalInterestPA: number;
  maxLtvPercent: number;
  allowedPurities: string;
  minAmount: number;
  maxAmount: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  minPrincipalPayment: number;
  processingFeeLabel: string;
  monthlyInterestMandatory: boolean;
  status: "Active" | "Inactive";
}

export interface GoldLoanRecord {
  id: string;
  loanNo: string;
  memberId: string;
  memberName: string;
  phone: string;
  ornamentSummary: string;
  grossWeightGrams: number;
  purity: "22K" | "24K" | "18K";
  sanctionedAmount: number;
  outstandingPrincipal: number;
  interestRatePA: number;
  monthlyInterestDue: number;
  minPrincipalRule: number;
  nextDueDate: string;
  status: "Active" | "Pending Review" | "Overdue" | "Closed";
}

export type LedgerCategory =
  | "gold_loan"
  | "fixed_deposit"
  | "share_capital"
  | "cash_bank"
  | "income_expense";

export interface LedgerEntryRecord {
  id: string;
  voucherNo: string;
  date: string;
  ledgerCategory: LedgerCategory;
  accountHead: string;
  subLedger: string;
  particulars: string;
  type: "Credit" | "Debit";
  amount: number;
  branch: string;
}

export type DisbursementMethod = "IMPS" | "NEFT" | "RTGS" | "UPI" | "Cash" | "Cheque";

export interface LoanDisbursementRecord {
  id: string;
  loanNo: string;
  memberId: string;
  memberName: string;
  phone: string;
  schemeName: string;
  sanctionedAmount: number;
  processingFee: number;
  netDisbursementAmount: number;
  approvedDate: string;
  approvedBy: string;
  status: "Pending Disbursement" | "Disbursed";
  payoutMethod?: DisbursementMethod;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  chequeNumber?: string;
  utrReference?: string;
  disbursedAt?: string;
  disbursedBy?: string;
}

export type NotificationCategory = "New Product" | "Rate Update" | "Announcement" | "Society Notice";

export type NotificationAudience =
  | "All Members"
  | "FD Holders"
  | "Gold Loan Borrowers"
  | "Shareholders";

export type NotificationChannel = "App Push" | "WhatsApp" | "SMS";

export interface CustomerNotificationRecord {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  audience: NotificationAudience;
  channels: NotificationChannel[];
  linkedProductName?: string;
  status: "Live" | "Draft" | "Archived";
  publishedAt: string;
  publishedBy: string;
}

export interface EmployeeRecord {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  role: ActiveRole;
  department: string;
  designation: string;
  branch: string;
  employmentType: "Full-Time" | "Contract";
  dateOfJoining: string;
  status: "Active" | "On Leave";
  privileges: string[];
}
