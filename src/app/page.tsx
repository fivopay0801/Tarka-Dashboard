import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { TarkaLogo } from "@/components/ui";

export default function HomePage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-linear-to-br from-blue-50 via-background-primary to-amber-50/40">
      <div className="max-w-2xl w-full bg-white rounded-2xl border border-border-light border-t-4 border-t-primary-600 shadow-stripe p-8 text-center space-y-6">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <TarkaLogo variant="en" className="border border-border-light p-2 rounded-xl" />
          <TarkaLogo variant="mr" className="border border-border-light p-2 rounded-xl" />
        </div>
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-primary-200 px-3 py-1 text-xs font-bold text-primary-700">
            <ShieldCheck className="h-3.5 w-3.5 text-saffron-500" />
            <span>FivoPay CBS • Trust is Power !</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900">
            Tarka Urban Co-op Credit Society Ltd.
          </h1>
          <p className="text-sm text-neutral-600">
            Role-based frontend dashboard screens for Ledger, Customers & KYC, Share Purchase, Fixed Deposits, Gold Loans, Reports, Exports, and Employee Onboarding.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D5BF2] text-white text-sm font-semibold hover:bg-primary-700 transition-colors shadow-xs"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-border bg-white text-neutral-800 text-sm font-semibold hover:bg-neutral-50 transition-colors"
          >
            <span>Go to Login Screen</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
