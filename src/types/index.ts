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
  | "gold_loans:collections"
  | "disbursements:view"
  | "disbursements:process"
  | "ledger:view"
  | "ledger:entry"
  | "cash_desk:view"
  | "cash_desk:open"
  | "cash_desk:close"
  | "cash_desk:approve"
  | "reports:view"
  | "exports:download"
  | "employees:view"
  | "employees:create"
  | "notifications:view"
  | "notifications:publish"
  | "rbac:view"
  | "audit_logs:view";

export interface AuthUser {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  role: ActiveRole;
  designation: string;
  branchName: string;
}

export interface AuditLogRecord {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  actor_branch: string | null;
  event_type: string;
  action: string;
  resource: string;
  resource_path: string;
  resource_id: string | null;
  outcome: "success" | "failure";
  status_code: number;
  changed_fields: string[];
  details: Record<string, string | number | boolean>;
  ip_address: string | null;
  user_agent: string | null;
  created_at?: string;
  createdAt?: string;
}

export interface AuditLogsResponse {
  rows: AuditLogRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CustomerRecord {
  id: string;
  memberId: string;
  fileNo?: string | null;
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
  referenceMemberNumber?: string | null;
  referencePersonName?: string | null;
  referenceMemberId?: number | null;
}

export interface ReferenceLookupResponse {
  found: boolean;
  reference_member_id: number | null;
  reference_member_number: string | null;
  reference_person_name: string | null;
  member_id: string | null;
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
  change_notes?: Record<string, number>;
  received_total?: number;
  change_total?: number;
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
  fileNo?: string | null;
  memberId: string;
  memberName: string;
  phone: string;
  ornamentSummary: string;
  grossWeightGrams: number;
  netWeightGrams?: number;
  purity: "22K" | "24K" | "18K";
  sanctionedAmount: number;
  outstandingPrincipal: number;
  interestRatePA: number;
  monthlyInterestDue: number;
  isOverdue?: boolean;
  minPrincipalRule: number;
  nextDueDate: string;
  status: "Active" | "Pending Review" | "Overdue" | "Closed";
  disbursementStatus?: "pending_disbursement" | "assigned_to_cashier" | "disbursed" | null;
  disbursedAt?: string | null;
  reviewRemarks?: string | null;
  assignedCashierId?: number | null;
  assignedCashierName?: string | null;
  assignedByName?: string | null;
  assignedAt?: string | null;
  assignmentNote?: string | null;
  assignedCollectionAmount?: number | null;
  lastPaymentDate?: string | null;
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
  assignedCashierId?: number | null;
  assignedCashierName?: string | null;
  assignedByName?: string | null;
  assignedAt?: string | null;
  assignmentNote?: string | null;
  assignedCollectionAmount?: number | null;
  lastPaymentDate?: string | null;
}

export type DisbursementMethod =
  | "IMPS"
  | "NEFT"
  | "RTGS"
  | "UPI"
  | "Cash"
  | "Cheque"
  | "Bank Transfer"
  | "Cash + Online";

export interface LoanDisbursementRecord {
  id: string;
  disbursementId?: number | null;
  goldLoanId?: string;
  disbursementType?: "initial" | "topup";
  topupId?: number | null;
  loanNo: string;
  fileNo?: string | null;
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


export type NpaRiskBucket = "current" | "watchlist" | "npa" | "critical";
export type LoanNoticeType = "reminder" | "npa_demand" | "final_auction";

export interface NpaGoldLoanItem {
  id: number;
  loan_number: string;
  member_id: number;
  member_code: string;
  member_name: string;
  member_phone: string;
  member_email?: string | null;
  branch_id?: string | null;
  branch_name?: string | null;
  gold_weight_grams: number;
  gold_purity: string;
  gold_item_description?: string | null;
  sanctioned_amount: number;
  outstanding_principal: number;
  interest_due: number;
  total_due: number;
  effective_monthly_rate: number;
  is_overdue_rate: boolean;
  days_overdue: number;
  months_due: number;
  risk_bucket: NpaRiskBucket;
  disbursed_at?: string | null;
  last_payment_date?: string | null;
  next_due_date?: string | null;
  notice_count: number;
  last_notice_at?: string | null;
  last_notice_type?: LoanNoticeType | null;
  last_notice_number?: string | null;
}

export interface NpaOverviewKpis {
  total_npa_loans: number;
  critical_loans_count: number;
  watchlist_count: number;
  active_disbursed_count: number;
  total_npa_principal: number;
  total_npa_interest: number;
}

export interface NpaOverviewResponse {
  kpis: NpaOverviewKpis;
  loans: NpaGoldLoanItem[];
}

export interface LoanNoticeRecord {
  id: number;
  notice_number: string;
  gold_loan_id: number;
  member_id: number;
  notice_type: LoanNoticeType;
  days_overdue_at_send: number;
  outstanding_principal_at_send: number;
  interest_due_at_send: number;
  subject: string;
  message: string;
  channels: string[];
  recipient_email?: string | null;
  email_status: "sent" | "failed" | "skipped" | "pending";
  email_error?: string | null;
  sent_by_id?: number | null;
  sent_by_role?: string | null;
  sent_by_name?: string | null;
  sent_at: string;
}

export interface SendLoanNoticeResponse {
  notice: LoanNoticeRecord;
  notices?: LoanNoticeRecord[];
  email_sent: boolean;
  email_error?: string | null;
  notification_sent: boolean;
}

export interface GoldLoanTopUpSummary {
  loan_id: number;
  loan_number: string;
  approved_limit: number;
  current_eligible_limit: number;
  effective_limit: number;
  outstanding_principal: number;
  pending_reserved: number;
  available_topup: number;
  is_eligible: boolean;
  block_reason?: string | null;
  processing_fee_percent: number;
}

export interface GoldLoanTopUpRecord {
  id: number;
  topup_number: string;
  gold_loan_id: number;
  member_id: number;
  requested_amount: number;
  approved_amount?: number | null;
  processing_fee: number;
  processing_fee_mode: "deducted" | "cash_separate";
  outstanding_before: number;
  available_limit_before: number;
  outstanding_after?: number | null;
  status: "pending" | "approved_pending_disbursement" | "rejected" | "disbursed";
  requested_by_role?: string | null;
  reviewed_by_role?: string | null;
  reviewed_at?: string | null;
  review_remarks?: string | null;
  assigned_cashier_id?: number | null;
  assigned_cashier_name?: string | null;
  disbursement_id?: number | null;
  disbursed_at?: string | null;
  created_at: string;
}

export interface GoldLoanPaymentSnapshot {
  id?: number;
  receipt_id?: string;
  total_paid: number;
  interest_paid: number;
  principal_paid: number;
  interest_waived_amount?: number;
  remaining_principal?: number;
  payment_mode: string;
  paid_by?: string | null;
  payment_reference?: string | null;
  payment_details?: PaymentDetailsPayload | null;
  cash_denominations?: CashDenominationsPayload | null;
  created_at?: string;
}

export interface GoldLoanPaymentChangeRequest {
  id: number;
  gold_loan_id: number;
  gold_loan_payment_id: number | null;
  member_id: number;
  receipt_id: string;
  request_type: "edit" | "delete";
  status: "pending" | "approved" | "rejected";
  reason: string;
  before_values: GoldLoanPaymentSnapshot;
  proposed_values?: GoldLoanPaymentSnapshot | null;
  requested_by_id: number;
  requested_by_role: string;
  requested_by_name?: string | null;
  reviewed_by_id?: number | null;
  reviewed_by_role?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  branch?: string | null;
  created_at: string;
  updated_at: string;
  loan?: {
    id: number;
    loan_number: string;
    file_no?: string | null;
    outstanding_amount: number;
    status: string;
  } | null;
  member?: {
    id: number;
    member_id: string;
    full_name: string;
    mobile: string;
  } | null;
}
