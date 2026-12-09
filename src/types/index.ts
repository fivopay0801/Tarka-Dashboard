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
  | "dividends:view"
  | "dividends:declare"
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
  paymentMode: PaymentMode;
  paymentReference?: string | null;
  paymentDetails?: PaymentDetailsPayload | null;
  status: "Allotted" | "Pending Approval";
}

export type PaymentMode = "Cash" | "UPI" | "Bank Transfer" | "Cheque";

export interface PaymentDetailsPayload {
  upi_id?: string;
  transfer_type?: "NEFT" | "RTGS" | "IMPS";
  bank_name?: string;
  account_no?: string;
  transaction_id?: string;
  cheque_no?: string;
  cheque_date?: string;
  payment_date?: string;
}

export interface CashDenominationsPayload {
  notes: Record<string, number>;
  total: number;
}

export interface FdClosurePreview {
  is_premature: boolean;
  days_elapsed: number;
  accrued_interest: number;
  payable_interest_percent: number;
  penalty_percent: number;
  payable_interest: number;
  penalty_amount: number;
  final_payout_amount: number;
}

export interface FixedDepositRecord {
  id: string;
  fdNumber: string;
  memberId: string;
  memberName: string;
  productId?: string;
  productName?: string;
  principal: number;
  interestRatePA: number;
  tenureMonths: number;
  payoutType?: "maturity" | "monthly";
  expectedInterest?: number;
  maturityAmount: number;
  prematurePayoutPercent: number;
  prematurePenaltyPercent: number;
  paymentMode?: string | null;
  cashDenominations?: CashDenominationsPayload | null;
  paymentReference?: string | null;
  paymentDetails?: PaymentDetailsPayload | null;
  nomineeName?: string | null;
  startDate: string;
  maturityDate: string;
  status: "Active" | "Matured" | "Premature Closed";
  isPrematureClosed?: boolean;
  closedAt?: string | null;
  accruedInterest?: number | null;
  payableInterest?: number | null;
  penaltyAmount?: number | null;
  finalPayoutAmount?: number | null;
  closurePaymentMode?: string | null;
  closureCashDenominations?: CashDenominationsPayload | null;
  closurePaymentReference?: string | null;
  closurePaymentDetails?: PaymentDetailsPayload | null;
  closurePreview?: FdClosurePreview | null;
}

export interface FdProductRecord {
  id: string;
  code: string;
  name: string;
  interestRatePA: number;
  minAmount: number;
  maxAmount: number | null;
  tenureMonths: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  payoutMode: "At Maturity" | "Monthly" | "All Modes";
  prematurePayoutPercent: number;
  prematurePenaltyPercent: number;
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
  disbursementStatus?: "pending_disbursement" | "assigned_to_cashier" | "disbursed" | null;
  disbursedAt?: string | null;
  reviewRemarks?: string | null;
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
  paymentMode?: string | null;
  cashDenominations?: CashDenominationsPayload | null;
  paymentReference?: string | null;
  paymentDetails?: PaymentDetailsPayload | null;
}

export type DisbursementMethod = "IMPS" | "NEFT" | "RTGS" | "UPI" | "Cash" | "Cheque" | "Bank Transfer";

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
  paidToName?: string;
  disbursedAmount?: number;
  payoutMethod?: DisbursementMethod;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  chequeNumber?: string;
  utrReference?: string;
  paymentDetails?: PaymentDetailsPayload | null;
  remarks?: string;
  disbursedAt?: string;
  disbursedBy?: string;
}

export type NotificationCategory = "New Product" | "Rate Update" | "Announcement" | "Society Notice";

export type NotificationAudience =
  | "All Members"
  | "FD Holders"
  | "Gold Loan Borrowers"
  | "Shareholders"
  | "Specific Member(s)";

export interface NotificationTargetMember {
  id: number;
  member_id: string;
  full_name: string;
}

export type NotificationChannel = "App Push" | "WhatsApp" | "SMS";

export interface CustomerNotificationRecord {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  audience: NotificationAudience;
  targetMembers?: NotificationTargetMember[];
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

export interface DividendAllocation {
  id?: number;
  declaration_id?: number;
  member_id: number;
  member_code: string;
  member_name: string;
  branch: string;
  shares_held: number;
  share_percentage: number;
  dividend_amount: number;
}

export interface DividendDeclaration {
  id: number;
  declaration_code: string;
  title: string;
  financial_year: string;
  total_profit_pool: number;
  total_eligible_shares: number;
  dividend_per_share: number;
  total_allocated_amount: number;
  total_members: number;
  notes?: string | null;
  created_by_role?: string | null;
  created_at: string;
  allocations?: DividendAllocation[];
}

export interface DividendPreviewResponse {
  total_profit_pool: number;
  total_eligible_shares: number;
  dividend_per_share: number;
  total_allocated_amount: number;
  total_members: number;
  allocations: DividendAllocation[];
}
