import type { RoleDefinition } from "@/lib/rbac";
import type {
  ActiveRole,
  AuditLogsResponse,
  AuthUser,
  CashDenominationsPayload,
  PaymentDetailsPayload,
  CustomerNotificationRecord,
  CustomerRecord,
  DisbursementMethod,
  EmployeeRecord,
  FdClosurePreview,
  FdProductRecord,
  FixedDepositRecord,
  GoldLoanRecord,
  LedgerCategory,
  LedgerEntryRecord,
  LoanDisbursementRecord,
  NotificationAudience,
  NotificationCategory,
  NotificationChannel,
  NotificationTargetMember,
  Permission,
  SharePurchaseRecord,
} from "@/types";
import { API_BASE_URL, apiRequest, getAuthToken } from "./api";

async function fetchAuthorizedPdfBlob(path: string): Promise<Blob> {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch PDF (${res.status})`);
  }
  return res.blob();
}

export interface BackendMember {
  id: number;
  member_id: string;
  file_no?: string | null;
  mobile: string;
  full_name: string | null;
  email: string | null;
  address: string | null;
  branch: string | null;
  reference_member_number?: string | null;
  reference_person_name?: string | null;
  reference_member_id?: number | null;
  aadhar_url: string | null;
  pan_url: string | null;
  kyc_status: "pending" | "verified" | "rejected";
  kyc_rejection_reason: string | null;
  is_active: boolean;
  membership_since: string | null;
  created_at: string;
  fixed_deposits?: BackendFixedDeposit[];
  share_purchases?: BackendSharePurchase[];
  gold_loans?: BackendGoldLoan[];
  summary?: {
    total_fds: number;
    active_fds: number;
    total_active_fd_principal: number;
    total_shares: number;
    current_share_price: number;
    total_shareholding_value: number;
    total_gold_loans: number;
    active_gold_loans: number;
    total_gold_loan_outstanding: number;
  };
}

export interface BackendFdProduct {
  id: number;
  name: string;
  tenure_months: number;
  interest_rate: number | string;
  min_amount: number | string;
  max_amount: number | string | null;
  payout_type: "maturity" | "monthly" | "both";
  premature_payout_percent: number | string;
  premature_penalty_percent: number | string;
  is_active: boolean;
}

export interface BackendFixedDeposit {
  id: number;
  fd_number: string;
  member_id: number;
  fd_product_id: number;
  product_name?: string;
  principal_amount: number;
  tenure_months: number;
  interest_rate: number;
  payout_type: "maturity" | "monthly" | string;
  expected_interest: number;
  maturity_amount: number;
  premature_payout_percent?: number;
  premature_penalty_percent?: number;
  payment_mode?: string | null;
  cash_denominations?: CashDenominationsPayload | null;
  payment_reference?: string | null;
  payment_details?: PaymentDetailsPayload | null;
  nominee_name?: string | null;
  start_date: string;
  maturity_date: string;
  status: "active" | "premature_closed" | "matured_closed";
  is_premature_closed?: boolean;
  closed_at?: string | null;
  accrued_interest?: number | null;
  payable_interest?: number | null;
  penalty_amount?: number | null;
  final_payout_amount?: number | null;
  closure_payment_mode?: string | null;
  closure_cash_denominations?: CashDenominationsPayload | null;
  closure_payment_reference?: string | null;
  closure_payment_details?: PaymentDetailsPayload | null;
  closure_preview?: FdClosurePreview | null;
  product?: {
    id: number;
    name: string;
    payout_type?: string;
    premature_payout_percent?: number;
    premature_penalty_percent?: number;
  };
  member?: {
    id: number;
    member_id: string;
    full_name: string | null;
    mobile: string;
  };
}

export interface BackendShareConfig {
  id: number;
  price_per_share: number;
  min_shares: number;
  max_shares: number;
  updated_at?: string;
}

export interface BackendSharePurchase {
  id: number;
  member_id: number;
  folio_number: string;
  certificate_no: string;
  quantity: number;
  price_per_share: number | string;
  total_amount: number | string;
  payment_mode: string;
  payment_reference?: string | null;
  payment_details?: PaymentDetailsPayload | null;
  total_shares_after: number;
  created_at?: string;
  createdAt?: string;
  member?: {
    id: number;
    member_id: string;
    full_name: string | null;
  };
}

export interface BackendGoldLoanConfig {
  id: number;
  base_weight_grams: number;
  base_price: number;
  rate_per_gram: number;
  rates_by_purity: {
    "24K": number;
    "22K": number;
    "20K": number;
    "18K": number;
  };
  max_ltv_ratio: number;
  base_monthly_rate: number;
  overdue_monthly_rate: number;
  overdue_days_threshold: number;
  second_overdue_monthly_rate: number;
  second_overdue_days_threshold: number;
  min_principal_payment: number;
  processing_fee_percent: number;
  updated_at?: string;
}

export interface BackendGoldLoanPayment {
  id: number;
  receipt_id: string;
  total_paid: number;
  interest_paid: number;
  interest_waived_amount?: number;
  interest_waiver_reason?: string | null;
  principal_paid: number;
  remaining_principal: number;
  applied_monthly_rate: number;
  next_monthly_interest: number;
  payment_mode: string;
  paid_by?: string | null;
  payment_reference?: string | null;
  created_at: string;
}

export interface BackendGoldLoanOrnament {
  ornament_type: string;
  purity: "24K" | "22K" | "20K" | "18K";
  gross_weight_grams: number;
  net_weight_grams: number;
  rate_per_gram?: number;
  market_value?: number;
  photo_url?: string | null;
}

export interface BackendGoldLoan {
  id: number;
  loan_number: string;
  file_no?: string | null;
  member_id: number;
  ornament_type: string;
  purity: "24K" | "22K" | "20K" | "18K";
  weight_grams: number;
  gross_weight_grams?: number;
  net_weight_grams?: number;
  gold_photo_url?: string | null;
  ornaments?: BackendGoldLoanOrnament[];
  rate_per_gram: number;
  market_value: number;
  max_eligible_amount: number;
  loan_amount: number;
  outstanding_amount: number;
  scheme_name: string;
  base_monthly_rate: number;
  overdue_monthly_rate: number;
  overdue_days_threshold: number;
  second_overdue_monthly_rate: number;
  second_overdue_days_threshold: number;
  processing_fee: number;
  monthly_interest_due: number;
  accrued_interest_carryforward?: number;
  single_month_interest?: number;
  effective_monthly_rate?: number;
  months_due?: number;
  interest_paid_until?: string | null;
  next_due_date?: string | null;
  is_overdue?: boolean;
  days_since_last_payment?: number;
  assigned_cashier_id?: number | null;
  assigned_cashier_name?: string | null;
  assigned_by_name?: string | null;
  assigned_at?: string | null;
  assignment_note?: string | null;
  assigned_collection_amount?: number | null;
  branch: string | null;
  visit_date?: string | null;
  visit_slot?: string | null;
  status: "pending" | "active" | "rejected" | "closed";
  disbursement_status?: "pending_disbursement" | "assigned_to_cashier" | "disbursed" | null;
  disbursed_at?: string | null;
  review_remarks?: string | null;
  created_at: string;
  last_payment_date: string | null;
  payments?: BackendGoldLoanPayment[];
  member?: {
    id: number;
    member_id: string;
    full_name: string | null;
    mobile: string;
  };
}

export interface BackendGoldLoanQuote {
  purity: "24K" | "22K" | "20K" | "18K";
  weight_grams: number;
  gross_weight_grams?: number;
  net_weight_grams?: number;
  gold_photo_url?: string | null;
  rate_per_gram: number;
  market_value: number;
  max_ltv_ratio: number;
  max_eligible_amount: number;
  requested_amount: number;
  processing_fee: number;
  net_disbursement_amount: number;
  base_monthly_rate: number;
  overdue_monthly_rate: number;
  overdue_days_threshold: number;
  second_overdue_monthly_rate: number;
  second_overdue_days_threshold: number;
  min_principal_payment: number;
  estimated_monthly_interest: number;
}

export interface BackendGoldLoanPaySummary {
  loan_id: number;
  loan_number: string;
  status: string;
  disbursement_status: "pending_disbursement" | "assigned_to_cashier" | "disbursed" | null;
  disbursed_at: string | null;
  outstanding_principal: number;
  accrued_interest_carryforward: number;
  base_monthly_rate: number;
  overdue_monthly_rate: number;
  overdue_days_threshold: number;
  second_overdue_monthly_rate: number;
  second_overdue_days_threshold: number;
  interest_due: number;
  effective_monthly_rate: number;
  months_due: number;
  applied_monthly_rate: number;
  is_overdue: boolean;
  min_principal_payment: number;
  max_payable: number;
  next_due_date?: string | null;
}

export interface BackendEmployee {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  branch: string;
  shift: string | null;
  metadata?: {
    department?: string;
    designation?: string;
    employmentType?: "Full-Time" | "Contract";
    dateOfJoining?: string;
    privileges?: string[];
  };
  is_active: boolean;
  created_at: string;
}

export interface BackendDisbursementItem {
  id: number | string;
  gold_loan_id: number;
  disbursement_type?: "initial" | "topup";
  topup_id?: number | null;
  topup_number?: string | null;
  loan_number: string;
  file_no?: string | null;
  member_id: string;
  member_db_id: number;
  member_name: string;
  phone: string;
  scheme_name: string;
  branch: string | null;
  sanctioned_amount: number;
  processing_fee: number;
  processing_fee_mode?: "deducted" | "cash_separate";
  processing_fee_cash_denominations?: CashDenominationsPayload | null;
  net_disbursement_amount: number;
  approved_date: string;
  approved_by_role: string;
  status: "pending_disbursement" | "disbursed";
  disbursement: {
    id: number;
    paid_to_name: string;
    disbursed_amount: number;
    payment_mode: string;
    payment_reference?: string | null;
    payment_details?: PaymentDetailsPayload | null;
    transaction_id: string | null;
    remarks: string | null;
    recorded_by_id: number;
    recorded_by_role: string;
    recorded_by_name: string | null;
    disbursed_at: string;
  } | null;
}

export interface BackendLedgerEntry {
  id: number;
  voucher_no: string;
  entry_date: string;
  ledger_category: LedgerCategory;
  account_head: string;
  sub_ledger: string;
  particulars: string;
  type: "Credit" | "Debit";
  amount: number;
  branch: string;
  payment_mode?: string | null;
  cash_denominations?: CashDenominationsPayload | null;
  payment_reference?: string | null;
  payment_details?: PaymentDetailsPayload | null;
  reference_type?: string | null;
  reference_id?: number | null;
}

export interface BackendDenominationSummary {
  denominations: number[];
  in_counts: Record<string, number>;
  out_counts: Record<string, number>;
  net_counts: Record<string, number>;
  total_cash_in: number;
  total_cash_out: number;
  net_cash_drawer: number;
}

export interface BackendLedgerResponse {
  entries: BackendLedgerEntry[];
  summary: {
    count: number;
    total_credit: number;
    total_debit: number;
    net_balance: number;
  };
  denomination_summary?: BackendDenominationSummary;
}

export interface BackendCashSession {
  id: number;
  branch: string;
  business_date: string;
  status: "open" | "pending_review" | "closed";
  opening_cash_denominations: CashDenominationsPayload;
  opening_cash_amount: number;
  previous_closing_amount: number | null;
  opening_variance: number;
  opening_reason: string | null;
  opened_by_id: number;
  opened_by_role: string;
  opened_at: string;
  closing_cash_denominations: CashDenominationsPayload | null;
  closing_cash_amount: number | null;
  expected_closing_amount: number | null;
  closing_variance: number | null;
  closing_reason: string | null;
  closed_by_id: number | null;
  closed_by_role: string | null;
  closed_at: string | null;
  reviewed_by_id: number | null;
  reviewed_by_role: string | null;
  reviewed_at: string | null;
}

export interface BackendCashDeskState {
  branch: string;
  business_date: string;
  session: BackendCashSession | null;
  previous_closed_session: BackendCashSession | null;
  recent_sessions?: BackendCashSession[];
  entries: Array<BackendLedgerEntry & { cash_amount: number }>;
  denomination_summary: BackendDenominationSummary;
  summary: {
    cash_received: number;
    cash_paid_out: number;
    net_cash_movement: number;
    expected_closing_amount: number | null;
  };
}

export interface BackendPortfolioPoint {
  month: string;
  fdLakhs: number;
  goldLoanLakhs: number;
  sharesLakhs: number;
  fdAmount?: number;
  goldLoanAmount?: number;
  sharesAmount?: number;
}

export interface BackendAnalyticsOverview {
  timeframe: "weekly" | "3m" | "6m";
  trunc_unit: "week" | "month";
  stats: {
    totalMembers: number;
    activeMembers: number;
    pendingKyc: number;
    fdCorpus: number;
    goldLoanBook: number;
    shareCapital: number;
    activeFds: number;
    activeGoldLoans: number;
    overdueGoldLoans: number;
    pendingReviewGoldLoans: number;
  };
  previousMonthStats?: {
    totalMembers: number;
    activeMembers: number;
    fdCorpus: number;
    goldLoanBook: number;
    shareCapital: number;
  };
  portfolioChart: BackendPortfolioPoint[];
}

export interface BackendTrendPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export interface BackendAnalyticsTrends {
  module: "customers" | "deposits" | "shares" | "gold_loans" | "ledger";
  weekly: BackendTrendPoint[];
  monthly: BackendTrendPoint[];
}

export interface BackendReportTileSummary {
  id: "kyc" | "shares" | "fd" | "gold" | "ledger";
  title: string;
  subtitle: string;
  iconBg: string;
  recordCount: number;
  highlightLabel: string;
  highlightValue: string;
}

export interface BackendReportResponse {
  type: "kyc" | "shares" | "fd" | "gold" | "ledger";
  count: number;
  rows: Array<Record<string, unknown>>;
}

export interface BackendNotification {
  id: number;
  title: string;
  message: string;
  category: NotificationCategory;
  audience: NotificationAudience;
  target_members?: NotificationTargetMember[];
  channels: NotificationChannel[];
  linked_product_name: string | null;
  status: "Live" | "Draft" | "Archived";
  published_at: string | null;
  published_by: string;
  created_at: string;
}

export function mapBackendNotification(n: BackendNotification): CustomerNotificationRecord {
  return {
    id: String(n.id),
    title: n.title,
    message: n.message,
    category: n.category,
    audience: n.audience,
    targetMembers: Array.isArray(n.target_members) ? n.target_members : [],
    channels: Array.isArray(n.channels) ? n.channels : ["App Push"],
    linkedProductName: n.linked_product_name || undefined,
    status: n.status,
    publishedAt: n.published_at
      ? new Date(n.published_at).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : n.status === "Draft"
      ? "Draft"
      : "—",
    publishedBy: n.published_by || "Society Admin",
  };
}

export function mapBackendLedgerEntry(e: BackendLedgerEntry): LedgerEntryRecord {
  return {
    id: String(e.id),
    voucherNo: e.voucher_no,
    date: String(e.entry_date).slice(0, 10),
    ledgerCategory: e.ledger_category,
    accountHead: e.account_head,
    subLedger: e.sub_ledger || "-",
    particulars: e.particulars,
    type: e.type,
    amount: Number(e.amount),
    branch: e.branch || "Tarka Urban Co-op Credit Society - Main Branch",
    paymentMode: e.payment_mode || null,
    cashDenominations: e.cash_denominations || null,
    paymentReference: e.payment_reference || null,
    paymentDetails: e.payment_details || null,
  };
}

export function mapBackendDisbursement(item: BackendDisbursementItem): LoanDisbursementRecord {
  const disb = item.disbursement;
  const approvedBy =
    item.approved_by_role === "director"
      ? "Director / Director"
      : item.approved_by_role === "manager"
      ? "Society Manager"
      : item.approved_by_role || "Society Manager";

  return {
    id: String(item.id),
    disbursementId: disb?.id ?? null,
    goldLoanId: String(item.gold_loan_id ?? item.id),
    disbursementType: item.disbursement_type === "topup" ? "topup" : "initial",
    topupId: item.topup_id ?? null,
    loanNo: item.loan_number,
    fileNo: item.file_no || null,
    memberId: item.member_id,
    memberName: item.member_name,
    phone: item.phone || "—",
    schemeName: item.scheme_name,
    sanctionedAmount: Number(item.sanctioned_amount),
    processingFee: Number(item.processing_fee || 0),
    netDisbursementAmount: Number(item.net_disbursement_amount),
    approvedDate: String(item.approved_date).slice(0, 10),
    approvedBy,
    status: item.status === "disbursed" ? "Disbursed" : "Pending Disbursement",
    paidToName: disb?.paid_to_name,
    disbursedAmount: disb ? Number(disb.disbursed_amount) : undefined,
    payoutMethod: disb?.payment_mode as DisbursementMethod | undefined,
    utrReference: disb?.payment_reference || disb?.transaction_id || undefined,
    paymentDetails: disb?.payment_details || null,
    remarks: disb?.remarks || undefined,
    disbursedAt: disb?.disbursed_at
      ? new Date(disb.disbursed_at).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : undefined,
    disbursedBy: disb?.recorded_by_name || disb?.recorded_by_role || undefined,
  };
}

export interface BackendRbacRole {
  id: number;
  slug: string;
  label: string;
  description: string;
  badge_color: "primary" | "info" | "success" | "warning" | "neutral";
  default_home: string;
  is_system: boolean;
  is_active: boolean;
  permissions: Permission[];
}

export function mapBackendRbacRole(r: BackendRbacRole): RoleDefinition {
  return {
    id: mapBackendRoleToFrontend(r.slug),
    label: r.label,
    description: r.description || "",
    defaultHome: r.default_home || "/dashboard",
    badgeColor: r.badge_color || "success",
    permissions: Array.isArray(r.permissions) ? r.permissions : [],
    isSystem: Boolean(r.is_system),
  };
}

export function mapBackendRoleToFrontend(backendRole: string): ActiveRole {
  const normalized = backendRole.trim().toLowerCase();
  if (normalized === "director") return "admin";
  if (normalized === "manager") return "branch_manager";
  if (normalized === "cashier") return "cashier";
  return normalized;
}

export function mapFrontendRoleToBackend(frontendRole: ActiveRole): string {
  if (frontendRole === "admin") return "director";
  if (frontendRole === "branch_manager") return "manager";
  return frontendRole;
}

export function mapDirectorToAuthUser(director: {
  id: number;
  name: string;
  email: string;
  role: string;
}): AuthUser {
  return {
    id: String(director.id),
    employeeId: `TARKA-DIR-${String(director.id).padStart(3, "0")}`,
    fullName: director.name,
    email: director.email,
    role: mapBackendRoleToFrontend(director.role),
    designation: "Director / Director",
    branchName: "Tarka Urban Co-op Credit Society - Main Branch",
  };
}

export function mapEmployeeToAuthUser(employee: BackendEmployee): AuthUser {
  const mappedRole = mapBackendRoleToFrontend(employee.role);
  return {
    id: String(employee.id),
    employeeId: `TARKA-EMP-${String(employee.id).padStart(3, "0")}`,
    fullName: employee.name,
    email: employee.email,
    role: mappedRole,
    designation:
      employee.metadata?.designation ||
      (mappedRole === "branch_manager" ? "Society Manager" : mappedRole === "cashier" ? "Cashier / Teller" : employee.role),
    branchName: employee.branch || "Tarka Urban Co-op Credit Society - Main Branch",
  };
}

export function mapMemberToCustomer(m: BackendMember): CustomerRecord {
  const kycMap: Record<BackendMember["kyc_status"], CustomerRecord["kycStatus"]> = {
    verified: "Verified",
    pending: "Pending",
    rejected: "Rejected",
  };
  return {
    id: String(m.id),
    memberId: m.member_id,
    fileNo: m.file_no || null,
    fullName: m.full_name || `Member ${m.member_id}`,
    phone: m.mobile,
    email: m.email || "—",
    branch: m.branch || "Tarka Urban Co-op Credit Society - Main Branch",
    kycStatus: kycMap[m.kyc_status] || "Pending",
    aadhaarMasked: m.aadhar_url ? "Uploaded (S3)" : "Not Uploaded",
    panMasked: m.pan_url ? "Uploaded (S3)" : "Not Uploaded",
    accountStatus: m.is_active ? "Active" : "Inactive",
    sharesCount: m.summary?.total_shares ?? (m.share_purchases?.reduce((s, p) => s + Number(p.quantity), 0) || 0),
    fdCount: m.summary?.total_fds ?? (m.fixed_deposits?.length || 0),
    goldLoanCount: m.summary?.total_gold_loans ?? (m.gold_loans?.length || 0),
    joinedAt: (m.membership_since || m.created_at || new Date().toISOString()).slice(0, 10),
    address: m.address || "—",
    referenceMemberNumber: m.reference_member_number ?? null,
    referencePersonName: m.reference_person_name ?? null,
    referenceMemberId: m.reference_member_id ?? null,
  };
}

export function mapBackendFdProduct(p: BackendFdProduct): FdProductRecord {
  const payoutMap: Record<BackendFdProduct["payout_type"], FdProductRecord["payoutMode"]> = {
    maturity: "At Maturity",
    monthly: "Monthly",
    both: "All Modes",
  };
  const payoutPct = Number(p.premature_payout_percent ?? 60);
  const penaltyPct = Number(p.premature_penalty_percent ?? Math.max(0, 100 - payoutPct));
  return {
    id: String(p.id),
    code: `FD-${String(p.id).padStart(3, "0")}`,
    name: p.name,
    interestRatePA: Number(p.interest_rate),
    minAmount: Number(p.min_amount),
    maxAmount: p.max_amount !== null && p.max_amount !== undefined ? Number(p.max_amount) : null,
    tenureMonths: p.tenure_months,
    minTenureMonths: p.tenure_months,
    maxTenureMonths: p.tenure_months,
    payoutMode: payoutMap[p.payout_type] || "All Modes",
    prematurePayoutPercent: payoutPct,
    prematurePenaltyPercent: penaltyPct,
    status: p.is_active ? "Active" : "Inactive",
  };
}

export function mapBackendFd(fd: BackendFixedDeposit): FixedDepositRecord {
  const statusMap: Record<BackendFixedDeposit["status"], FixedDepositRecord["status"]> = {
    active: "Active",
    matured_closed: "Matured",
    premature_closed: "Premature Closed",
  };
  const prematurePayoutPercent = Number(
    fd.premature_payout_percent ?? fd.product?.premature_payout_percent ?? 60
  );
  const prematurePenaltyPercent = Number(
    fd.premature_penalty_percent ?? fd.product?.premature_penalty_percent ?? 40
  );
  return {
    id: String(fd.id),
    fdNumber: fd.fd_number,
    memberId: fd.member?.member_id || String(fd.member_id),
    memberName: fd.member?.full_name || `Member #${fd.member_id}`,
    productId: String(fd.fd_product_id),
    productName: fd.product_name || fd.product?.name,
    principal: Number(fd.principal_amount),
    interestRatePA: Number(fd.interest_rate),
    tenureMonths: fd.tenure_months,
    payoutType: fd.payout_type === "monthly" ? "monthly" : "maturity",
    expectedInterest: Number(fd.expected_interest),
    maturityAmount: Number(fd.maturity_amount),
    prematurePayoutPercent,
    prematurePenaltyPercent,
    paymentMode: fd.payment_mode || null,
    cashDenominations: fd.cash_denominations || null,
    paymentReference: fd.payment_reference || null,
    paymentDetails: fd.payment_details || null,
    nomineeName: fd.nominee_name || null,
    startDate: String(fd.start_date).slice(0, 10),
    maturityDate: String(fd.maturity_date).slice(0, 10),
    status: statusMap[fd.status] || "Active",
    isPrematureClosed: Boolean(fd.is_premature_closed),
    closedAt: fd.closed_at ? String(fd.closed_at).slice(0, 10) : null,
    accruedInterest:
      fd.accrued_interest !== null && fd.accrued_interest !== undefined
        ? Number(fd.accrued_interest)
        : null,
    payableInterest:
      fd.payable_interest !== null && fd.payable_interest !== undefined
        ? Number(fd.payable_interest)
        : null,
    penaltyAmount:
      fd.penalty_amount !== null && fd.penalty_amount !== undefined
        ? Number(fd.penalty_amount)
        : null,
    finalPayoutAmount:
      fd.final_payout_amount !== null && fd.final_payout_amount !== undefined
        ? Number(fd.final_payout_amount)
        : null,
    closurePaymentMode: fd.closure_payment_mode || null,
    closureCashDenominations: fd.closure_cash_denominations || null,
    closurePaymentReference: fd.closure_payment_reference || null,
    closurePaymentDetails: fd.closure_payment_details || null,
    closurePreview: fd.closure_preview || null,
  };
}

export function mapBackendSharePurchase(s: BackendSharePurchase): SharePurchaseRecord {
  const modeLower = (s.payment_mode || "").toLowerCase();
  const paymentMode: SharePurchaseRecord["paymentMode"] = modeLower.includes("cash")
    ? "Cash"
    : modeLower.includes("cheque")
    ? "Cheque"
    : modeLower.includes("bank") || modeLower.includes("neft") || modeLower.includes("rtgs") || modeLower.includes("imps")
    ? "Bank Transfer"
    : "UPI";
  return {
    id: String(s.id),
    certificateNo: s.certificate_no,
    memberId: s.member?.member_id || String(s.member_id),
    memberName: s.member?.full_name || `Member #${s.member_id}`,
    shares: Number(s.quantity),
    faceValue: Number(s.price_per_share),
    totalAmount: Number(s.total_amount),
    purchaseDate: String(s.created_at || s.createdAt || "").slice(0, 10),
    paymentMode,
    paymentReference: s.payment_reference || null,
    paymentDetails: s.payment_details || null,
    status: "Allotted",
  };
}

export function mapBackendGoldLoan(g: BackendGoldLoan): GoldLoanRecord {
  const statusMap: Record<BackendGoldLoan["status"], GoldLoanRecord["status"]> = {
    active: "Active",
    pending: "Pending Review",
    rejected: "Closed",
    closed: "Closed",
  };
  const purity: GoldLoanRecord["purity"] =
    g.purity === "24K" || g.purity === "18K" ? g.purity : "22K";
  const baseDate = new Date(g.last_payment_date || g.created_at || Date.now());
  baseDate.setMonth(baseDate.getMonth() + 1);

  return {
    id: String(g.id),
    loanNo: g.loan_number,
    fileNo: g.file_no || null,
    memberId: g.member?.member_id || String(g.member_id),
    memberName: g.member?.full_name || `Member #${g.member_id}`,
    phone: g.member?.mobile || "—",
    ornamentSummary: g.ornament_type,
    grossWeightGrams: Number(g.gross_weight_grams ?? g.weight_grams),
    netWeightGrams: Number(g.net_weight_grams ?? g.weight_grams),
    purity,
    sanctionedAmount: Number(g.loan_amount),
    outstandingPrincipal: Number(g.outstanding_amount),
    interestRatePA: Number((Number(g.base_monthly_rate) * 12).toFixed(2)),
    monthlyInterestDue: Number(g.monthly_interest_due),
    isOverdue: Boolean(g.is_overdue),
    minPrincipalRule: 500,
    nextDueDate: g.next_due_date
      ? String(g.next_due_date).slice(0, 10)
      : baseDate.toISOString().slice(0, 10),
    status: statusMap[g.status] || "Pending Review",
    disbursementStatus: g.disbursement_status || null,
    disbursedAt: g.disbursed_at || null,
    reviewRemarks: g.review_remarks || null,
    assignedCashierId: g.assigned_cashier_id ?? null,
    assignedCashierName: g.assigned_cashier_name ?? null,
    assignedByName: g.assigned_by_name ?? null,
    assignedAt: g.assigned_at ?? null,
    assignmentNote: g.assignment_note ?? null,
    assignedCollectionAmount:
      g.assigned_collection_amount !== null && g.assigned_collection_amount !== undefined
        ? Number(g.assigned_collection_amount)
        : null,
    lastPaymentDate: g.last_payment_date ?? null,
  };
}

export function mapBackendEmployee(emp: BackendEmployee): EmployeeRecord {
  return {
    id: String(emp.id),
    employeeId: `TARKA-EMP-${String(emp.id).padStart(3, "0")}`,
    fullName: emp.name,
    email: emp.email,
    phone: emp.phone || "—",
    role: mapBackendRoleToFrontend(emp.role),
    department: emp.metadata?.department || "Society Operations",
    designation: emp.metadata?.designation || emp.role,
    branch: emp.branch || "Tarka Urban Co-op Credit Society - Main Branch",
    employmentType: emp.metadata?.employmentType || "Full-Time",
    dateOfJoining: emp.metadata?.dateOfJoining || String(emp.created_at).slice(0, 10),
    status: emp.is_active ? "Active" : "On Leave",
    privileges: emp.metadata?.privileges || [],
  };
}

export type BackendStaffLoginResponse =
  | {
      token: string;
      user_type: "director";
      default_home: string;
      user: { id: number; name: string; email: string; role: string };
    }
  | {
      token: string;
      user_type: "employee";
      default_home: string;
      user: BackendEmployee;
    };

export const tarkaApi = {
  // Auth
  loginStaff: (email: string, password: string) =>
    apiRequest<BackendStaffLoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
      auth: false,
    }),
  logoutStaff: () =>
    apiRequest<null>("/auth/logout", {
      method: "POST",
    }),

  loginDirector: (email: string, password: string) =>
    apiRequest<{ token: string; director: { id: number; name: string; email: string; role: string } }>(
      "/director/login",
      { method: "POST", body: JSON.stringify({ email, password }), auth: false }
    ),

  loginEmployee: (email: string, password: string) =>
    apiRequest<{ token: string; employee: BackendEmployee }>(
      "/employee/login",
      { method: "POST", body: JSON.stringify({ email, password }), auth: false }
    ),

  getDirectorProfile: () =>
    apiRequest<{ id: number; name: string; email: string; role: string }>("/director/profile"),

  getEmployeeProfile: () => apiRequest<BackendEmployee>("/employee/profile"),

  // Members & KYC
  getMembers: () => apiRequest<BackendMember[]>("/director/members"),
  getMemberById: (id: string) => apiRequest<BackendMember>(`/director/members/${id}`),
  createMember: (formData: FormData) =>
    apiRequest<BackendMember>("/director/members", {
      method: "POST",
      body: formData,
    }),
  lookupReferenceMember: (query: string, excludeMemberId?: string | number) => {
    const sp = new URLSearchParams({ query });
    if (excludeMemberId !== undefined) {
      sp.set("exclude_member_id", String(excludeMemberId));
    }
    return apiRequest<import("@/types").ReferenceLookupResponse>(
      `/director/members/reference-lookup?${sp.toString()}`
    );
  },
  updateMember: (
    id: string,
    body: Partial<{
      full_name: string;
      mobile: string;
      email: string | null;
      address: string | null;
      branch: string;
      is_active: boolean;
      reference_member_number: string | null;
      reference_person_name: string | null;
    }>
  ) =>
    apiRequest<BackendMember>(`/director/members/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  uploadMemberDocuments: (id: string, formData: FormData) =>
    apiRequest<BackendMember>(`/director/members/${encodeURIComponent(id)}/documents`, {
      method: "POST",
      body: formData,
    }),
  updateMemberKyc: (id: string, status: "pending" | "verified" | "rejected", rejection_reason?: string) =>
    apiRequest<BackendMember>(`/director/members/${id}/kyc`, {
      method: "PATCH",
      body: JSON.stringify({ status, rejection_reason }),
    }),

  // FD Products & FDs
  getFdProducts: () => apiRequest<BackendFdProduct[]>("/director/fd-products"),
  createFdProduct: (body: {
    name: string;
    tenure_months: number;
    interest_rate: number;
    min_amount: number;
    max_amount: number | null;
    payout_type: "maturity" | "monthly" | "both";
    premature_payout_percent?: number;
    premature_penalty_percent?: number;
    is_active?: boolean;
  }) =>
    apiRequest<BackendFdProduct>("/director/fd-products", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateFdProduct: (id: string, body: Partial<BackendFdProduct>) =>
    apiRequest<BackendFdProduct>(`/director/fd-products/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  getFixedDeposits: () => apiRequest<BackendFixedDeposit[]>("/director/fixed-deposits"),
  getFixedDepositById: (id: string) =>
    apiRequest<BackendFixedDeposit>(`/director/fixed-deposits/${encodeURIComponent(id)}`),
  getFixedDepositReconciliations: (id: string) =>
    apiRequest<FdReconciliationRecord[]>(
      `/director/fixed-deposits/${encodeURIComponent(id)}/reconciliations`
    ),
  openFixedDeposit: (body: {
    member_id: string | number;
    fd_product_id: number;
    principal_amount: number;
    payout_type: "maturity" | "monthly";
    nominee_name?: string;
    payment_mode?: string;
    cash_denominations?: CashDenominationsPayload;
    payment_details?: PaymentDetailsPayload;
    payment_reference?: string;
  }) =>
    apiRequest<BackendFixedDeposit>("/director/fixed-deposits", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  closeFixedDeposit: (
    id: string,
    body?: {
      payment_mode?: string;
      cash_denominations?: CashDenominationsPayload;
      payment_details?: PaymentDetailsPayload;
      payment_reference?: string;
    }
  ) =>
    apiRequest<
      BackendFixedDeposit & {
        closure_receipt?: FdClosurePreview;
      }
    >(`/director/fixed-deposits/${encodeURIComponent(id)}/close`, {
      method: "POST",
      body: JSON.stringify(body || {}),
    }),
  reconcileFixedDeposit: (
    id: string,
    body: {
      reason: string;
      principal_amount?: number;
      tenure_months?: number;
      interest_rate?: number;
      payout_type?: "maturity" | "monthly" | "both";
      nominee_name?: string | null;
      start_date?: string;
      maturity_date?: string;
      payment_mode?: string | null;
      payment_reference?: string | null;
    }
  ) =>
    apiRequest<BackendFixedDeposit>(
      `/director/fixed-deposits/${encodeURIComponent(id)}/reconcile`,
      { method: "PATCH", body: JSON.stringify(body) }
    ),

  // Shares
  getShareConfig: () => apiRequest<BackendShareConfig>("/director/share-config"),
  updateShareConfig: (price_per_share: number) =>
    apiRequest<BackendShareConfig>("/director/share-config", {
      method: "PUT",
      body: JSON.stringify({ price_per_share }),
    }),
  getSharePurchases: () => apiRequest<BackendSharePurchase[]>("/director/shares"),
  purchaseShares: (body: {
    member_id: string | number;
    quantity: number;
    payment_mode: string;
    cash_denominations?: CashDenominationsPayload;
    payment_details?: PaymentDetailsPayload;
    payment_reference?: string;
  }) =>
    apiRequest<BackendSharePurchase>("/director/shares/purchase", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Gold Loans & Config
  getGoldLoanConfig: () => apiRequest<BackendGoldLoanConfig>("/director/gold-loan-config"),
  updateGoldLoanConfig: (body: {
    base_weight_grams: number;
    base_price: number;
    base_monthly_rate?: number;
    overdue_monthly_rate?: number;
    overdue_days_threshold?: number;
    second_overdue_monthly_rate?: number;
    second_overdue_days_threshold?: number;
    min_principal_payment?: number;
    processing_fee_percent?: number;
    rates_by_purity?: Record<string, number>;
  }) =>
    apiRequest<BackendGoldLoanConfig>("/director/gold-loan-config", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  getGoldLoanQuote: (params: {
    purity: "24K" | "22K" | "20K" | "18K";
    weight_grams: number;
    requested_amount?: number;
  }) => {
    const sp = new URLSearchParams({
      purity: params.purity,
      weight_grams: String(params.weight_grams),
    });
    if (params.requested_amount !== undefined) {
      sp.set("requested_amount", String(params.requested_amount));
    }
    return apiRequest<BackendGoldLoanQuote>(`/director/gold-loans/quote?${sp.toString()}`);
  },
  getGoldLoanPaySummary: (id: string) =>
    apiRequest<BackendGoldLoanPaySummary>(
      `/director/gold-loans/${encodeURIComponent(id)}/pay-summary`
    ),
  getGoldLoans: () => apiRequest<BackendGoldLoan[]>("/director/gold-loans"),
  applyGoldLoan: (
    body:
      | FormData
      | {
          member_id: string | number;
          ornament_type: string;
          purity: "24K" | "22K" | "20K" | "18K";
          weight_grams: number;
          gross_weight_grams?: number;
          net_weight_grams?: number;
          requested_amount: number;
          base_monthly_rate?: number;
          overdue_monthly_rate?: number;
          overdue_days_threshold?: number;
          second_overdue_monthly_rate?: number;
          second_overdue_days_threshold?: number;
          processing_fee?: number;
          visit_date?: string;
          visit_slot?: string;
          branch?: string;
        }
  ) =>
    apiRequest<BackendGoldLoan>("/director/gold-loans", {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  updateGoldLoanTerms: (
    id: string | number,
    body: Partial<{
      base_monthly_rate: number;
      overdue_monthly_rate: number;
      overdue_days_threshold: number;
      second_overdue_monthly_rate: number;
      second_overdue_days_threshold: number;
      processing_fee: number;
      gross_weight_grams: number;
      net_weight_grams: number;
      loan_amount: number;
      ornament_type: string;
      purity: "24K" | "22K" | "20K" | "18K";
      scheme_name: string;
      visit_date: string | null;
      visit_slot: string | null;
      reason: string;
    }>
  ) =>
    apiRequest<BackendGoldLoan>(`/director/gold-loans/${encodeURIComponent(String(id))}/terms`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  uploadGoldLoanPhoto: (id: string | number, formData: FormData) =>
    apiRequest<BackendGoldLoan>(`/director/gold-loans/${encodeURIComponent(String(id))}/photo`, {
      method: "POST",
      body: formData,
    }),
  getGoldLoanById: (id: string) => apiRequest<BackendGoldLoan>(`/director/gold-loans/${id}`),
  reviewGoldLoan: (id: string, status: "active" | "rejected", remarks?: string) =>
    apiRequest<BackendGoldLoan>(`/director/gold-loans/${id}/review`, {
      method: "PATCH",
      body: JSON.stringify({ status, remarks }),
    }),
  payGoldLoan: (
    id: string,
    body: {
      amount: number;
      payment_mode: string;
      cash_denominations?: CashDenominationsPayload;
      payment_details?: PaymentDetailsPayload;
      payment_reference?: string;
      interest_waiver_rate?: number;
      interest_waiver_reason?: string;
      interest_months?: number;
      paid_by?: string | null;
    }
  ) =>
    apiRequest<{ payment: BackendGoldLoanPayment; loan: BackendGoldLoan }>(
      `/director/gold-loans/${encodeURIComponent(id)}/pay`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
  assignGoldLoanCashier: (
    id: string,
    body: {
      assigned_cashier_id: number | null;
      assignment_note?: string;
      assigned_collection_amount?: number | null;
    }
  ) =>
    apiRequest<BackendGoldLoan>(`/director/gold-loans/${encodeURIComponent(id)}/assign`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  getAssignableCashiers: () =>
    apiRequest<Array<{ id: number; name: string; role: string; designation: string }>>(
      "/director/gold-loans/cashiers"
    ),

  // Employees
  getEmployees: () => apiRequest<BackendEmployee[]>("/employee"),
  createEmployee: (body: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    role: string;
    branch: string;
    shift?: string;
    metadata?: Record<string, unknown>;
  }) =>
    apiRequest<BackendEmployee>("/employee/create", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateEmployee: (
    id: string,
    body: Partial<{
      name: string;
      phone: string | null;
      role: string;
      branch: string;
      shift: string | null;
      metadata: Record<string, unknown>;
      is_active: boolean;
    }>
  ) =>
    apiRequest<BackendEmployee>(`/employee/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deactivateEmployee: (id: string) =>
    apiRequest<BackendEmployee>(`/employee/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // RBAC
  getRbacRoles: () => apiRequest<BackendRbacRole[]>("/rbac/roles"),
  createRbacRole: (body: {
    label: string;
    description?: string;
    badge_color?: string;
    permissions: Permission[];
  }) =>
    apiRequest<BackendRbacRole>("/rbac/roles", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateRbacRolePermissions: (slug: string, permissions: Permission[]) =>
    apiRequest<BackendRbacRole>(`/rbac/roles/${encodeURIComponent(slug)}/permissions`, {
      method: "PUT",
      body: JSON.stringify({ permissions }),
    }),
  deleteRbacRole: (slug: string) =>
    apiRequest<{ slug: string }>(`/rbac/roles/${encodeURIComponent(slug)}`, {
      method: "DELETE",
    }),

  // Disbursements (recording)
  getDisbursements: (status?: "pending" | "disbursed") =>
    apiRequest<BackendDisbursementItem[]>(
      status ? `/director/disbursements?status=${encodeURIComponent(status)}` : "/director/disbursements"
    ),
  recordDisbursement: (
    loanId: string,
    body: {
      paid_to_name: string;
      disbursed_amount: number;
      processing_fee?: number;
      processing_fee_mode?: "deducted" | "cash_separate" | "upi_separate" | "bank_separate";
      processing_fee_cash_denominations?: CashDenominationsPayload;
      payment_mode: string;
      cash_amount?: number;
      online_amount?: number;
      online_mode?: "UPI" | "Bank Transfer";
      transaction_id?: string;
      remarks?: string;
      cash_denominations?: CashDenominationsPayload;
      payment_details?: PaymentDetailsPayload;
      payment_reference?: string;
    }
  ) =>
    apiRequest<BackendDisbursementItem>(`/director/disbursements/${encodeURIComponent(loanId)}/record`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateDisbursementTransactionId: (disbursementId: number | string, transactionId: string) =>
    apiRequest<BackendDisbursementItem>(
      `/director/disbursements/${encodeURIComponent(String(disbursementId))}/transaction-id`,
      {
        method: "PATCH",
        body: JSON.stringify({ transaction_id: transactionId }),
      }
    ),

  recordTopUpDisbursement: (
    topupId: number | string,
    body: {
      paid_to_name: string;
      disbursed_amount: number;
      processing_fee?: number;
      processing_fee_mode?: "deducted" | "cash_separate" | "upi_separate" | "bank_separate";
      processing_fee_cash_denominations?: CashDenominationsPayload;
      payment_mode: string;
      transaction_id: string;
      remarks?: string;
      cash_denominations?: CashDenominationsPayload;
      payment_details?: PaymentDetailsPayload;
      payment_reference?: string;
    }
  ) =>
    apiRequest<import("@/types").GoldLoanTopUpRecord>(
      `/director/disbursements/topups/${encodeURIComponent(String(topupId))}/record`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
  getGoldLoanTopUpSummary: (loanId: string | number) =>
    apiRequest<import("@/types").GoldLoanTopUpSummary>(
      `/director/gold-loans/${encodeURIComponent(String(loanId))}/topup-summary`
    ),
  getGoldLoanTopUps: (loanId: string | number) =>
    apiRequest<import("@/types").GoldLoanTopUpRecord[]>(
      `/director/gold-loans/${encodeURIComponent(String(loanId))}/topups`
    ),
  requestGoldLoanTopUp: (
    loanId: string | number,
    body: { requested_amount: number; processing_fee?: number }
  ) =>
    apiRequest<import("@/types").GoldLoanTopUpRecord>(
      `/director/gold-loans/${encodeURIComponent(String(loanId))}/topup`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
  reviewGoldLoanTopUp: (
    topupId: number | string,
    body: {
      status: "approved" | "rejected";
      approved_amount?: number;
      processing_fee?: number;
      remarks?: string;
    }
  ) =>
    apiRequest<import("@/types").GoldLoanTopUpRecord>(
      `/director/gold-loans/topups/${encodeURIComponent(String(topupId))}/review`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      }
    ),

  // Ledger
  getLedger: (params?: {
    category?: string;
    from_date?: string;
    to_date?: string;
    type?: string;
    branch?: string;
    search?: string;
    sub_ledger?: string;
    payment_mode?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v) sp.set(k, v);
      });
    }
    const qs = sp.toString();
    return apiRequest<BackendLedgerResponse>(qs ? `/ledger?${qs}` : "/ledger");
  },
  createLedgerEntry: (body: {
    entry_date?: string;
    ledger_category: LedgerCategory;
    account_head: string;
    sub_ledger?: string;
    particulars: string;
    type: "Credit" | "Debit";
    amount: number;
    branch?: string;
    payment_mode?: string;
    cash_denominations?: CashDenominationsPayload;
    payment_details?: PaymentDetailsPayload;
    payment_reference?: string;
  }) =>
    apiRequest<BackendLedgerEntry>("/ledger", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    getCashDesk: (branch?: string) => {
      const qs = branch ? `?branch=${encodeURIComponent(branch)}` : "";
      return apiRequest<BackendCashDeskState>(`/ledger/cash-desk${qs}`);
    },
    openCashDesk: (body: {
      branch?: string;
      opening_cash_denominations: CashDenominationsPayload;
      opening_reason?: string;
    }) =>
      apiRequest<BackendCashDeskState>("/ledger/cash-desk/open", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    closeCashDesk: (body: {
      branch?: string;
      closing_cash_denominations: CashDenominationsPayload;
      closing_reason?: string;
    }) =>
      apiRequest<BackendCashDeskState>("/ledger/cash-desk/close", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    approveCashDeskClose: (sessionId: number, branch?: string) => {
      const qs = branch ? `?branch=${encodeURIComponent(branch)}` : "";
      return apiRequest<BackendCashDeskState>(
        `/ledger/cash-desk/${encodeURIComponent(String(sessionId))}/approve${qs}`,
        { method: "POST" }
      );
    },

  // Analytics & Reports
  getAuditLogs: (params: {
    page: number;
    limit: number;
    search?: string;
    outcome?: "success" | "failure";
    from?: string;
    to?: string;
  }) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") sp.set(key, String(value));
    });
    return apiRequest<AuditLogsResponse>(`/director/audit-logs?${sp.toString()}`);
  },
  getAnalyticsOverview: (timeframe: "weekly" | "3m" | "6m" = "6m") =>
    apiRequest<BackendAnalyticsOverview>(`/director/analytics/overview?timeframe=${timeframe}`),
  getAnalyticsTrends: (module: "customers" | "deposits" | "shares" | "gold_loans" | "ledger") =>
    apiRequest<BackendAnalyticsTrends>(`/director/analytics/trends?module=${module}`),
  getReportsSummary: () => apiRequest<BackendReportTileSummary[]>("/director/reports/summary"),
  getReportByType: (
    type: "kyc" | "shares" | "fd" | "gold" | "ledger",
    params?: { from_date?: string; to_date?: string; branch?: string; status?: string }
  ) => {
    const sp = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v) sp.set(k, v);
      });
    }
    const qs = sp.toString();
    return apiRequest<BackendReportResponse>(
      qs ? `/director/reports/${type}?${qs}` : `/director/reports/${type}`
    );
  },

  fetchFdCertificatePdfBlob: (id: string | number) =>
    fetchAuthorizedPdfBlob(`/director/fixed-deposits/${encodeURIComponent(String(id))}/certificate/pdf`),
  fetchShareCertificatePdfBlob: (id: string | number) =>
    fetchAuthorizedPdfBlob(`/director/shares/${encodeURIComponent(String(id))}/certificate/pdf`),

  // Customer Notifications
  getNotifications: () => apiRequest<BackendNotification[]>("/director/notifications"),
  createNotification: (body: {
    title: string;
    message: string;
    category: NotificationCategory;
    audience: NotificationAudience;
    target_member_ids?: string[];
    channels: NotificationChannel[];
    linked_product_name?: string;
    status: "Live" | "Draft" | "Archived";
  }) =>
    apiRequest<BackendNotification>("/director/notifications", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateNotification: (
    id: string,
    body: Partial<{
      status: "Live" | "Draft" | "Archived";
      title: string;
      message: string;
      category: NotificationCategory;
      audience: NotificationAudience;
      channels: NotificationChannel[];
    }>
  ) =>
    apiRequest<BackendNotification>(`/director/notifications/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteNotification: (id: string) =>
    apiRequest<null>(`/director/notifications/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // Dividends (Distribution Reports)
  previewDividend: (profitPool: number) =>
    apiRequest<import("@/types").DividendPreviewResponse>(
      `/dividends/preview?profit_pool=${encodeURIComponent(String(profitPool))}`
    ),
  getDividends: () => apiRequest<import("@/types").DividendDeclaration[]>("/dividends"),
  getDividendById: (id: number | string) =>
    apiRequest<import("@/types").DividendDeclaration>(`/dividends/${encodeURIComponent(String(id))}`),
  createDividendDeclaration: (body: {
    title: string;
    financial_year: string;
    total_profit_pool: number;
    notes?: string;
  }) =>
    apiRequest<import("@/types").DividendDeclaration>("/dividends", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // NPA & Loan Notices
  getNpaGoldLoans: (bucket?: string) =>
    apiRequest<import("@/types").NpaOverviewResponse>(
      bucket ? `/director/gold-loans/npa?bucket=${encodeURIComponent(bucket)}` : "/director/gold-loans/npa"
    ),
  getLoanNotices: (loanId: string | number) =>
    apiRequest<import("@/types").LoanNoticeRecord[]>(
      `/director/gold-loans/${encodeURIComponent(String(loanId))}/notices`
    ),
  sendLoanNotice: (
    loanId: string | number,
    body: {
      notice_type: import("@/types").LoanNoticeType;
      subject?: string;
      message?: string;
      language?: "en" | "hi" | "mr";
      items?: {
        language: "en" | "hi" | "mr";
        subject: string;
        message: string;
      }[];
      send_email: boolean;
      send_app_notification: boolean;
      recipient_email?: string;
    }
  ) =>
    apiRequest<import("@/types").SendLoanNoticeResponse>(
      `/director/gold-loans/${encodeURIComponent(String(loanId))}/notices`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
  fetchNoticePdfBlob: (noticeId: number | string) =>
    fetchAuthorizedPdfBlob(`/director/gold-loans/notices/${encodeURIComponent(String(noticeId))}/pdf`),
  getGoldLoanReconciliations: (id: string | number) =>
    apiRequest<GoldLoanReconciliationRecord[]>(
      `/director/gold-loans/${encodeURIComponent(String(id))}/reconciliations`
    ),
  createGoldLoanPaymentRequest: (
    loanId: string | number,
    paymentId: number | string,
    body: {
      request_type: "edit" | "delete";
      reason: string;
      proposed_values?: {
        interest_paid: number;
        principal_paid: number;
        payment_mode: string;
        paid_by?: string | null;
        payment_reference?: string | null;
        payment_details?: import("@/types").PaymentDetailsPayload | null;
        cash_denominations?: import("@/types").CashDenominationsPayload | null;
      };
    }
  ) =>
    apiRequest<import("@/types").GoldLoanPaymentChangeRequest>(
      `/director/gold-loans/${encodeURIComponent(String(loanId))}/payments/${encodeURIComponent(String(paymentId))}/request`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
  getGoldLoanPaymentRequests: (params?: { status?: "pending" | "approved" | "rejected" | "all"; gold_loan_id?: string | number }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set("status", params.status);
    if (params?.gold_loan_id !== undefined && params.gold_loan_id !== "") {
      sp.set("gold_loan_id", String(params.gold_loan_id));
    }
    const qs = sp.toString();
    return apiRequest<import("@/types").GoldLoanPaymentChangeRequest[]>(
      `/director/gold-loans/payment-requests${qs ? `?${qs}` : ""}`
    );
  },
  reviewGoldLoanPaymentRequest: (
    requestId: number | string,
    body: { action: "approve" | "reject"; review_note?: string }
  ) =>
    apiRequest<import("@/types").GoldLoanPaymentChangeRequest>(
      `/director/gold-loans/payment-requests/${encodeURIComponent(String(requestId))}/review`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      }
    ),
};

export interface FdReconciliationRecord {
  id: number;
  fixed_deposit_id: number;
  actor_id: number | null;
  actor_role: string;
  reason: string;
  changed_fields: Record<string, { before: unknown; after: unknown }>;
  before_values: Record<string, unknown>;
  after_values: Record<string, unknown>;
  created_at: string;
}

export interface GoldLoanReconciliationRecord {
  id: number;
  gold_loan_id: number;
  actor_id: number | null;
  actor_role: string;
  reason: string;
  changed_fields: Record<string, { before: unknown; after: unknown }>;
  before_values: Record<string, unknown>;
  after_values: Record<string, unknown>;
  created_at: string;
}
