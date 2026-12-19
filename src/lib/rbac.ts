import type { ActiveRole, AuthUser, BuiltInRole, Permission } from "@/types";

export interface RoleDefinition {
  id: ActiveRole;
  label: string;
  description: string;
  defaultHome: string;
  badgeColor: "primary" | "info" | "success" | "warning" | "neutral";
  permissions: Permission[];
  isSystem?: boolean;
}

export interface RbacPermissionItem {
  permission: Permission;
  label: string;
  kind: "view" | "action";
  lockedForAdmin?: boolean;
}

export interface RbacScreenGroup {
  id: string;
  screen: string;
  route: string;
  viewPermission: Permission;
  items: RbacPermissionItem[];
}

export const ALL_PERMISSIONS: Permission[] = [
  "dashboard:view",
  "customers:view",
  "customers:create",
  "shares:view",
  "shares:create",
  "dividends:view",
  "dividends:declare",
  "deposits:view",
  "deposits:create",
  "gold_loans:view",
  "gold_loans:create",
  "gold_loans:emi",
  "gold_loans:collections",
  "disbursements:view",
  "disbursements:process",
  "ledger:view",
  "ledger:entry",
  "cash_desk:view",
  "cash_desk:open",
  "cash_desk:close",
  "cash_desk:approve",
  "reports:view",
  "exports:download",
  "employees:view",
  "employees:create",
  "notifications:view",
  "notifications:publish",
  "rbac:view",
  "audit_logs:view",
];

/**
 * Built-in system roles (`admin`, `branch_manager`, and `cashier`).
 * Additional custom roles created by Society Admin are stored dynamically and merged at runtime.
 */
export const ROLE_DEFINITIONS: Record<BuiltInRole, RoleDefinition> = {
  admin: {
    id: "admin",
    label: "Chairman",
    description: "Full access across all society screens, staff onboarding, disbursements, and RBAC.",
    defaultHome: "/dashboard",
    badgeColor: "primary",
    permissions: [...ALL_PERMISSIONS],
    isSystem: true,
  },
  branch_manager: {
    id: "branch_manager",
    label: "Society Manager",
    description: "Configurable screen & operational permissions across KYC, shares, FDs, gold loans, ledger, reports, and staff.",
    defaultHome: "/dashboard",
    badgeColor: "info",
    permissions: ALL_PERMISSIONS.filter((permission) => permission !== "audit_logs:view"),
    isSystem: true,
  },
  cashier: {
    id: "cashier",
    label: "Cashier / Teller",
    description: "Handles sanctioned loan disbursements (IMPS/NEFT/RTGS/UPI/Cash), EMI collections, FD & share receipts.",
    defaultHome: "/disbursements",
    badgeColor: "warning",
    permissions: [
      "dashboard:view",
      "customers:view",
      "shares:view",
      "shares:create",
      "deposits:view",
      "deposits:create",
      "gold_loans:view",
      "gold_loans:emi",
      "disbursements:view",
      "disbursements:process",
      "ledger:view",
      "ledger:entry",
      "cash_desk:view",
      "cash_desk:open",
      "cash_desk:close",
    ],
    isSystem: true,
  },
};

export const ROLE_TEMPLATES: Array<{ id: string; label: string; permissions: Permission[] }> = [
  {
    id: "empty",
    label: "Dashboard Only (Configure Manually)",
    permissions: ["dashboard:view"],
  },
  {
    id: "view_only",
    label: "View-Only Across Operations",
    permissions: [
      "dashboard:view",
      "customers:view",
      "shares:view",
      "deposits:view",
      "gold_loans:view",
      "disbursements:view",
      "ledger:view",
      "reports:view",
    ],
  },
  {
    id: "loan_officer",
    label: "Gold Loan Officer Preset",
    permissions: [
      "dashboard:view",
      "customers:view",
      "gold_loans:view",
      "gold_loans:create",
      "gold_loans:emi",
      "reports:view",
    ],
  },
  {
    id: "disbursement_desk",
    label: "Disbursement & Payout Desk Preset",
    permissions: [
      "dashboard:view",
      "customers:view",
      "gold_loans:view",
      "disbursements:view",
      "disbursements:process",
      "ledger:view",
      "ledger:entry",
    ],
  },
  {
    id: "accountant",
    label: "Accountant Preset",
    permissions: [
      "dashboard:view",
      "ledger:view",
      "ledger:entry",
      "reports:view",
      "exports:download",
    ],
  },
  {
    id: "front_desk",
    label: "Front Desk / KYC Preset",
    permissions: ["dashboard:view", "customers:view", "customers:create"],
  },
];

export const RBAC_SCREEN_GROUPS: RbacScreenGroup[] = [
  {
    id: "dashboard",
    screen: "Dashboard Overview",
    route: "/dashboard",
    viewPermission: "dashboard:view",
    items: [
      { permission: "dashboard:view", label: "View Dashboard Overview", kind: "view", lockedForAdmin: true },
    ],
  },
  {
    id: "customers",
    screen: "Customers & KYC",
    route: "/customers",
    viewPermission: "customers:view",
    items: [
      { permission: "customers:view", label: "View Members & KYC List", kind: "view" },
      { permission: "customers:create", label: "Onboard New Members", kind: "action" },
    ],
  },
  {
    id: "shares",
    screen: "Share Purchase",
    route: "/shares",
    viewPermission: "shares:view",
    items: [
      { permission: "shares:view", label: "View Share Register & Certificates", kind: "view" },
      { permission: "shares:create", label: "Create Share Purchase & Edit Face Value", kind: "action" },
    ],
  },
  {
    id: "dividends",
    screen: "Dividends",
    route: "/dividends",
    viewPermission: "dividends:view",
    items: [
      { permission: "dividends:view", label: "View & Export Dividend Distribution Reports", kind: "view" },
      { permission: "dividends:declare", label: "Generate & Save Dividend Distribution Reports", kind: "action" },
    ],
  },
  {
    id: "deposits",
    screen: "Fixed Deposits (FD)",
    route: "/deposits",
    viewPermission: "deposits:view",
    items: [
      { permission: "deposits:view", label: "View FDs & FD Products", kind: "view" },
      { permission: "deposits:create", label: "Book FD & Add / Toggle FD Products", kind: "action" },
    ],
  },
  {
    id: "gold_loans",
    screen: "Gold Loans",
    route: "/gold-loans",
    viewPermission: "gold_loans:view",
    items: [
      { permission: "gold_loans:view", label: "View Gold Loans & Live Rates", kind: "view" },
      { permission: "gold_loans:create", label: "Apply Loan, Review & Edit Gold Rate", kind: "action" },
      { permission: "gold_loans:emi", label: "Collect EMI & Principal Repayments", kind: "action" },
    ],
  },
  {
    id: "emi_collections",
    screen: "EMI Collection Queue",
    route: "/gold-loans/collections",
    viewPermission: "gold_loans:collections",
    items: [
      { permission: "gold_loans:collections", label: "View Assigned EMI Collection Queue", kind: "view" },
    ],
  },
  {
    id: "disbursements",
    screen: "Loan Disbursement",
    route: "/disbursements",
    viewPermission: "disbursements:view",
    items: [
      { permission: "disbursements:view", label: "View Pending Disbursement Queue & History", kind: "view" },
      { permission: "disbursements:process", label: "Record Loan Disbursement (To Whom, Amount, Txn ID)", kind: "action" },
    ],
  },
  {
    id: "ledger",
    screen: "Ledger & Account Books",
    route: "/ledger",
    viewPermission: "ledger:view",
    items: [
      { permission: "ledger:view", label: "View Ledger Books & Date Totals", kind: "view" },
      { permission: "ledger:entry", label: "Add New Account Entries / Vouchers", kind: "action" },
    ],
  },
  {
    id: "cash_desk",
    screen: "Cash Desk",
    route: "/cash-desk",
    viewPermission: "cash_desk:view",
    items: [
      { permission: "cash_desk:view", label: "View Cash Desk & Drawer Activity", kind: "view" },
      { permission: "cash_desk:open", label: "Open Cash Desk & Record Opening Balance", kind: "action" },
      { permission: "cash_desk:close", label: "Count & Close Cash Desk", kind: "action" },
      { permission: "cash_desk:approve", label: "Approve Cash Variances", kind: "action" },
    ],
  },
  {
    id: "reports",
    screen: "Reports & Exports",
    route: "/reports",
    viewPermission: "reports:view",
    items: [
      { permission: "reports:view", label: "View Society Report Tiles & Tables", kind: "view" },
      { permission: "exports:download", label: "Download PDF, Excel & CSV Exports", kind: "action" },
    ],
  },
  {
    id: "employees",
    screen: "Employees",
    route: "/employees",
    viewPermission: "employees:view",
    items: [
      { permission: "employees:view", label: "View Staff Directory", kind: "view" },
      { permission: "employees:create", label: "Add New Society Employees", kind: "action" },
    ],
  },
  {
    id: "notifications",
    screen: "Customer Updates & Notifications",
    route: "/notifications",
    viewPermission: "notifications:view",
    items: [
      { permission: "notifications:view", label: "View Customer Announcements & Previews", kind: "view" },
      { permission: "notifications:publish", label: "Create, Publish & Archive Notifications", kind: "action" },
    ],
  },
  {
    id: "rbac",
    screen: "RBAC Role & Access Matrix",
    route: "/rbac",
    viewPermission: "rbac:view",
    items: [
      { permission: "rbac:view", label: "View & Edit Role Access Matrix", kind: "view", lockedForAdmin: true },
    ],
  },
  {
    id: "audit_logs",
    screen: "Activity Logs",
    route: "/logs",
    viewPermission: "audit_logs:view",
    items: [
      { permission: "audit_logs:view", label: "View Staff Activity & Audit Logs", kind: "view", lockedForAdmin: true },
    ],
  },
];

export const DEMO_USERS: Record<BuiltInRole, AuthUser> = {
  admin: {
    id: "emp-admin-01",
    employeeId: "TARKA-ADM-001",
    fullName: "Rajesh Deshmukh",
    email: "admin@tarkacoop.in",
    role: "admin",
    designation: "Chairman",
    branchName: "Tarka Urban Co-op Credit Society - Main Branch",
  },
  branch_manager: {
    id: "emp-bm-01",
    employeeId: "TARKA-MGR-004",
    fullName: "Snehal Kulkarni",
    email: "manager@tarkacoop.in",
    role: "branch_manager",
    designation: "Society Manager",
    branchName: "Tarka Urban Co-op Credit Society - Main Branch",
  },
  cashier: {
    id: "emp-csh-01",
    employeeId: "TARKA-CSH-007",
    fullName: "Nitin Pawar",
    email: "cashier@tarkacoop.in",
    role: "cashier",
    designation: "Cashier / Teller",
    branchName: "Tarka Urban Co-op Credit Society - Main Branch",
  },
};

export function getDemoUserForRole(roleDef: RoleDefinition): AuthUser {
  if (roleDef.id === "admin") return DEMO_USERS.admin;
  if (roleDef.id === "branch_manager") return DEMO_USERS.branch_manager;
  if (roleDef.id === "cashier") return DEMO_USERS.cashier;
  return {
    id: `emp-preview-${roleDef.id}`,
    employeeId: `TARKA-${roleDef.id.slice(0, 3).toUpperCase()}-PREVIEW`,
    fullName: `${roleDef.label} Preview`,
    email: `${roleDef.id}@tarkacoop.in`,
    role: roleDef.id,
    designation: roleDef.label,
    branchName: "Tarka Urban Co-op Credit Society - Main Branch",
  };
}

export const ROUTE_PERMISSIONS: Record<string, Permission> = {
  "/dashboard": "dashboard:view",
  "/customers": "customers:view",
  "/shares": "shares:view",
  "/dividends": "dividends:view",
  "/deposits": "deposits:view",
  "/gold-loans": "gold_loans:view",
  "/gold-loans/collections": "gold_loans:collections",
  "/disbursements": "disbursements:view",
  "/cash-desk": "cash_desk:view",
  "/ledger": "ledger:view",
  "/reports": "reports:view",
  "/employees": "employees:view",
  "/notifications": "notifications:view",
  "/rbac": "rbac:view",
  "/logs": "audit_logs:view",
};

export function getDefaultRolePermissions(): Record<string, Permission[]> {
  return {
    admin: [...ROLE_DEFINITIONS.admin.permissions],
    branch_manager: [...ROLE_DEFINITIONS.branch_manager.permissions],
    cashier: [...ROLE_DEFINITIONS.cashier.permissions],
  };
}

export function hasPermission(
  role: ActiveRole | undefined,
  permission: Permission,
  customPermissions?: Record<string, Permission[]>
): boolean {
  if (!role) return false;
  if (customPermissions && customPermissions[role]) {
    return customPermissions[role].includes(permission);
  }
  const builtin = ROLE_DEFINITIONS[role as BuiltInRole];
  return builtin ? builtin.permissions.includes(permission) : false;
}

export function canAccessRoute(
  role: ActiveRole | undefined,
  pathname: string,
  customPermissions?: Record<string, Permission[]>
): boolean {
  if (!role) return false;
  const matchedPrefix = Object.keys(ROUTE_PERMISSIONS).find(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
  if (!matchedPrefix) return true;
  return hasPermission(role, ROUTE_PERMISSIONS[matchedPrefix], customPermissions);
}

export const FUTURE_ROLES_PREVIEW = [
  { role: "loan_officer", label: "Gold Loan Officer", plannedScope: "Gold Loan appraisal, live rate, overdue follow-up" },
  { role: "accountant", label: "Accountant", plannedScope: "General Ledger, Sub-Ledger, Trial Balance, Reports & Exports" },
  { role: "customer_service", label: "Front Desk / KYC", plannedScope: "Member onboarding & KYC document upload" },
];
