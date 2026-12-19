# Tarka Urban Co-op Credit Society Ltd. — Staff Operations Portal

Frontend web portal for **Tarka Urban Co-op Credit Society Ltd.** built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS v4**. Connects to the live backend API (`https://tarka.manalix.com/api/v1`) for member onboarding, share allotments, dividend reports, fixed deposits, gold loans, loan disbursements, ledger accounting, notifications, and dynamic RBAC.

---

## Tech Stack

- **Framework**: Next.js 15 (`App Router`), React 19, TypeScript 5
- **Styling**: Tailwind CSS v4, `clsx`, `tailwind-merge`, `class-variance-authority`
- **Icons & Charts**: `lucide-react`, `recharts`
- **Exports & Certificates**: `jspdf`, `jspdf-autotable`, `xlsx` (plus official backend `pdfkit` certificate downloads for Shares and FDs)
- **Localization**: Built-in English (`en`), Hindi (`hi`), and Marathi (`mr`) dictionaries

---

## Prerequisites

- **Node.js** `>= 20` (tested on Node `22.x`)
- **npm** `>= 10`

---

## Environment Setup

Create `.env.local` in the project root (or copy from `.env.example`):

```bash
cp .env.example .env.local
```

Default `.env.local` configuration:

```env
NEXT_PUBLIC_API_URL=https://tarka.manalix.com/api/v1
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
```

| Variable | Description | Default |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Backend REST API base URL (`/api/v1`) | `https://tarka.manalix.com/api/v1` |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | Set `"true"` only for offline demo preview | `false` |

---

## Getting Started

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Run the development server**:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser (redirects to `/login`).

3. **Type-check, lint, and production build**:

   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

4. **Start production server**:

   ```bash
   npm run start
   ```

---

## Key Modules

- **Unified Staff Login (`/login`)**: Single email & password sign-in (`POST /api/v1/auth/login`) for Directors, Managers, Cashiers, and custom RBAC roles with automatic redirect to each role's configured landing route.
- **Dashboard (`/dashboard`)**: Live portfolio KPIs, exact-rupee Portfolio Growth bar chart, Portfolio Mix donut chart, and live header Gold Rates + Date/Time bar.
- **Customers & KYC (`/customers`, `/customers/add`, `/customers/[id]`)**: Member onboarding, Aadhaar/PAN upload & replacement, KYC verification, profile editing, and quick targeted notification launch.
- **Share Purchase (`/shares`) & Dividends (`/dividends`)**: Share allotment, face-value configuration, official backend Share Certificate PDF preview/download, and pro-rata Dividend Distribution Report with PDF/Excel/CSV export.
- **Fixed Deposits (`/deposits`, `/deposits/add`, `/deposits/products`)**: Product setup, FD booking, premature/maturity closure with live quote, and official backend FD Certificate PDF preview/download.
- **Gold Loans (`/gold-loans`, `/gold-loans/apply`, `/gold-loans/[id]`, `/gold-loans/collections`, `/gold-loans/npa`)**: Live backend gold valuation quote, loan approval/rejection, billing cycle & repayment history, partial-months interest collection, loan top-ups, cashier assignment & EMI Collection Queue (`/gold-loans/collections`) with PDF/Excel/CSV export, and NPA monitoring & official notices.
- **Cash Desk & Denominations (`/cash-desk`)**: Daily drawer opening/closing with physical note & coin counts, plus **Cash Received + Change Returned** support across all cash transactions.
- **Loan Disbursements (`/disbursements`)**: Disbursement recording for approved Gold Loans with Cash Denominations, UPI, Bank Transfer, and Cheque tracking + voucher PDF.
- **Ledger & Cash Denominations (`/ledger`, `/ledger/[category]`)**: Category-wise books (`gold_loan`, `fixed_deposit`, `share_capital`, `cash_bank`, `income_expense`), branch cash denomination tracking, and duplicate UTR/reference protection.
- **Customer Updates (`/notifications`)**: Broadcast or targeted `Specific Member(s)` notifications with live mobile preview.
- **Staff & RBAC (`/employees`, `/employees/add`, `/rbac`)**: Employee onboarding with live RBAC Role Access Preview and full Role & Permission Matrix management.
- **Activity Logs (`/logs`)**: Near-live audit trail of staff sign-ins and API create/update/delete attempts, enabled for the Director by default and configurable through RBAC.
- **Reports (`/reports`, `/reports/[type]`)**: Branded PDF, Excel (`.xlsx`), and CSV exports across KYC, Shares, FD, Gold Loans, and Ledger.

---

## Folder Structure

```text
TARKA_URBAN_CO-OP_SOCIETY/
├── public/                         # Static assets & society logos
├── src/
│   ├── app/                        # Next.js App Router pages
│   │   ├── (auth)/login/           # Unified staff sign-in page
│   │   ├── api/health/             # Frontend health check route
│   │   ├── customers/              # Member directory, onboarding & 360° profile ([id])
│   │   ├── dashboard/              # Executive society overview & charts
│   │   ├── deposits/               # FD list, booking (/add) & FD products (/products)
│   │   ├── disbursements/          # Sanctioned gold loan payout recording
│   │   ├── dividends/              # Pro-rata dividend report & exports
│   │   ├── employees/              # Staff directory & 3-step onboarding (/add)
│   │   ├── gold-loans/             # Gold loan list, intake (/apply), repayment ([id]), EMI queue (/collections) & NPA (/npa)
│   │   ├── ledger/                 # Account books & cash denomination book ([category])
│   │   ├── notifications/          # Broadcast & member-targeted notifications
│   │   ├── rbac/                   # Dynamic Role & Permission Matrix
│   │   ├── reports/                # Society reports & branded exports ([type])
│   │   ├── shares/                 # Share allotments, config & certificates
│   │   ├── globals.css             # Tailwind v4 theme & design tokens
│   │   ├── layout.tsx              # Root layout & providers
│   │   └── page.tsx                # Root redirect
│   ├── components/
│   │   ├── layout/                 # AuthGuard, DashboardLayout, LanguageSwitcher, RoleSwitcher
│   │   ├── rbac/                   # PermissionGate wrapper
│   │   └── ui/                     # Reusable UI (Modal, Table, CashDenominationInput,
│   │                               # PaymentModeDetailsInput, Certificate modals, etc.)
│   ├── context/
│   │   ├── AuthContext.tsx         # Session state, backend login & RBAC matrix
│   │   └── LanguageContext.tsx     # Multi-language state (EN / HI / MR)
│   ├── lib/
│   │   ├── i18n/                   # Translation dictionaries (en.ts, hi.ts, mr.ts)
│   │   ├── ledgerMeta.ts           # Ledger categories & account heads
│   │   ├── rbac.ts                 # Permission definitions, screen groups & route guards
│   │   ├── reportExport.ts         # PDF (jsPDF + backend blob), Excel & CSV exporters
│   │   ├── reportsMeta.ts          # Report tile metadata
│   │   └── utils.ts                # Formatting helpers (formatINR, formatDateIN, cn)
│   ├── services/
│   │   ├── api.ts                  # Base fetch client, auth token storage & error class
│   │   └── tarkaApi.ts             # Typed backend API endpoints & response mappers
│   └── types/
│       └── index.ts                # Shared TypeScript interfaces & types
├── .env.example                    # Example environment variables
├── .env.local                      # Local environment configuration (gitignored)
├── next.config.ts                  # Next.js configuration
├── package.json                    # Dependencies & scripts
├── postcss.config.mjs              # PostCSS / Tailwind configuration
└── tsconfig.json                   # TypeScript configuration
```
