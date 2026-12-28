"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  BarChart3,
  BookOpen,
  ClipboardList,
  Clock,
  Coins,
  FileSpreadsheet,
  LayoutDashboard,
  Landmark,
  LogOut,
  Megaphone,
  Menu,
  Percent,
  PieChart,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { TarkaLogo } from "@/components/ui";
import {
  NewYearCelebrationOverlay,
  NewYearNavbarBadge,
  NewYearNavbarLights,
} from "@/components/festival/NewYearTheme";
import { tarkaApi } from "@/services/tarkaApi";
import type { Permission } from "@/types";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { RoleSwitcher } from "./RoleSwitcher";

interface NavItem {
  label: string;
  href: string;
  permission: Permission;
  icon: React.ReactNode;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const leaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = usePathname();
  const { user, roles, can, logout, isBackendSession } = useAuth();
  const { t } = useLanguage();
  const [nowLabel, setNowLabel] = useState<string>("");
  const [headerGoldRates, setHeaderGoldRates] = useState<{
    r24: number;
    r22: number;
    r18: number;
  } | null>(null);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const datePart = now.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const timePart = now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
      setNowLabel(`${datePart} • ${timePart}`);
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isBackendSession || !can("gold_loans:view")) return;
    let cancelled = false;
    tarkaApi
      .getGoldLoanConfig()
      .then((cfg) => {
        if (cancelled || !cfg?.rates_by_purity) return;
        setHeaderGoldRates({
          r24: Number(cfg.rates_by_purity["20K"] || 0),
          r22: Number(cfg.rates_by_purity["22K"] || 0),
          r18: Number(cfg.rates_by_purity["18K"] || 0),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, can]);

  const handleMouseEnter = () => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
    }
    leaveTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    setIsHovered(false);
    setMobileOpen(false);
  }, [pathname]);

  const sections: NavSection[] = [
    {
      title: t("nav.overview", "Overview"),
      items: [
        {
          label: t("nav.dashboard", "Dashboard"),
          href: "/dashboard",
          permission: "dashboard:view",
          icon: <LayoutDashboard className="h-5 w-5" />,
        },
      ],
    },
    {
      title: t("nav.banking", "Members & Products"),
      items: [
        {
          label: t("nav.customers", "Customers & KYC"),
          href: "/customers",
          permission: "customers:view",
          icon: <Users className="h-5 w-5" />,
        },
        {
          label: t("nav.shares", "Share Purchase"),
          href: "/shares",
          permission: "shares:view",
          icon: <PieChart className="h-5 w-5" />,
        },
        {
          label: t("nav.dividends", "Dividends"),
          href: "/dividends",
          permission: "dividends:view",
          icon: <Percent className="h-5 w-5" />,
        },
        {
          label: t("nav.deposits", "Fixed Deposits (FD)"),
          href: "/deposits",
          permission: "deposits:view",
          icon: <Landmark className="h-5 w-5" />,
        },
        {
          label: t("nav.goldLoans", "Gold Loans"),
          href: "/gold-loans",
          permission: "gold_loans:view",
          icon: <Coins className="h-5 w-5" />,
        },
        {
          label: t("nav.emiCollections", "EMI Collection Queue"),
          href: "/gold-loans/collections",
          permission: "gold_loans:collections",
          icon: <Banknote className="h-5 w-5" />,
        },
        {
          label: t("nav.disbursements", "Loan Disbursement"),
          href: "/disbursements",
          permission: "disbursements:view",
          icon: <Banknote className="h-5 w-5" />,
        },
        {
          label: t("nav.notifications", "Customer Updates"),
          href: "/notifications",
          permission: "notifications:view",
          icon: <Megaphone className="h-5 w-5" />,
        },
      ],
    },
    {
      title: t("nav.finance", "Ledger & Reports"),
      items: [
        {
          label: t("cashDesk.title", "Cash Desk"),
          href: "/cash-desk",
          permission: "cash_desk:view",
          icon: <Banknote className="h-5 w-5" />,
        },
        {
          label: t("nav.ledger", "Ledger"),
          href: "/ledger",
          permission: "ledger:view",
          icon: <BookOpen className="h-5 w-5" />,
        },
        {
          label: t("nav.reports", "Reports & Exports"),
          href: "/reports",
          permission: "reports:view",
          icon: <BarChart3 className="h-5 w-5" />,
        },
      ],
    },
    {
      title: t("nav.admin", "Staff & RBAC"),
      items: [
        {
          label: t("logs.breadcrumb", "Activity Logs"),
          href: "/logs",
          permission: "audit_logs:view",
          icon: <ClipboardList className="h-5 w-5" />,
        },
        {
          label: t("nav.employees", "Employees"),
          href: "/employees",
          permission: "employees:view",
          icon: <FileSpreadsheet className="h-5 w-5" />,
        },
        {
          label: t("nav.rbac", "RBAC Matrix"),
          href: "/rbac",
          permission: "rbac:view",
          icon: <ShieldCheck className="h-5 w-5" />,
        },
      ],
    },
  ];

  const isActive = (href: string) => {
    if (href === "/gold-loans" && pathname.startsWith("/gold-loans/collections")) return false;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const roleInfo = user ? roles.find((r) => r.id === user.role) || null : null;
  const userInitials = (user?.fullName || "TU")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleSignOut = () => {
    logout();
  };

  const renderSidebarContent = (expanded: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-linear-to-b from-[#091C4A] via-[#0F2766] to-[#13317C] text-white border-r border-white/10 overflow-hidden">
      <div className="h-1 w-full bg-linear-to-r from-saffron-500 via-white/80 to-success-500 shrink-0" />
      <div
        className={cn(
          "border-b border-white/10 flex items-center shrink-0 transition-all duration-200",
          expanded ? "px-3 py-3 justify-between gap-2" : "px-2 py-3 justify-center"
        )}
      >
        <Link
          href="/dashboard"
          className={cn("flex items-center justify-center min-w-0", expanded && "flex-1")}
        >
          {expanded ? (
            <div className="w-full rounded-xl bg-white px-2 py-1 shadow-xs">
              <TarkaLogo compact className="w-full" />
            </div>
          ) : (
            <TarkaLogo iconOnly className="bg-white/95 border-white/20 shadow-xs" />
          )}
        </Link>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-stripe text-blue-100 hover:bg-white/10"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4" aria-label="Main Navigation">
        {sections.map((section, sectionIdx) => {
          const visibleItems = section.items.filter((item) => can(item.permission));
          if (!visibleItems.length) return null;
          return (
            <div key={section.title} className="space-y-1">
              {expanded ? (
                <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-blue-200/60 whitespace-nowrap">
                  {section.title}
                </p>
              ) : (
                sectionIdx > 0 && <div className="h-px bg-white/10 mx-2 my-2" />
              )}
              {visibleItems.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={!expanded ? item.label : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center rounded-xl text-sm font-semibold transition-all",
                      expanded ? "gap-3 px-3 py-2.5 justify-start" : "px-0 py-2.5 justify-center",
                      active
                        ? "bg-[#1D5BF2] text-white shadow-md shadow-black/20"
                        : "text-blue-100/80 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <span className={cn("shrink-0", active ? "text-white" : "text-blue-200/80")}>
                      {item.icon}
                    </span>
                    {expanded && <span className="truncate whitespace-nowrap">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {user && roleInfo && (
        <div className="p-2.5 border-t border-white/10 bg-black/15 space-y-2.5 shrink-0">
          {expanded ? (
            <>
              <div className="flex items-center gap-2.5 px-1.5">
                <div className="w-9 h-9 rounded-full bg-white text-primary-800 text-xs font-extrabold flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{user.fullName}</p>
                  <p className="text-[11px] text-blue-200/80 truncate">{t(`roles.${user.role}`, roleInfo.label)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-white/15 bg-white/10 text-xs font-semibold text-white hover:bg-error-600 hover:border-error-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>{t("common.logout", "Sign Out")}</span>
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${user.fullName} (${roleInfo.label})`}
                className="w-9 h-9 rounded-full bg-white text-primary-800 text-xs font-extrabold flex items-center justify-center shadow-xs"
              >
                {userInitials}
              </div>
              <button
                type="button"
                title={t("common.logout", "Sign Out")}
                aria-label={t("common.logout", "Sign Out")}
                onClick={handleSignOut}
                className="w-9 h-9 flex items-center justify-center rounded-xl border border-white/15 bg-white/10 text-blue-100 hover:bg-error-600 hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background-primary">
      <NewYearCelebrationOverlay />
      {/* Desktop Icon-Rail Sidebar (expands on hover) */}
      <aside className="hidden lg:block w-18 shrink-0 relative z-40">
        <div
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className={cn(
            "fixed top-0 left-0 h-screen transition-all duration-200 ease-out",
            isHovered ? "w-64 shadow-stripe-lg" : "w-18"
          )}
        >
          {renderSidebarContent(isHovered)}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-neutral-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            {renderSidebarContent(true, true)}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-border-light px-4 sm:px-6 py-2 flex items-center justify-between gap-3">
          <NewYearNavbarLights />
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-stripe border border-border-light text-neutral-700 hover:bg-neutral-100"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/dashboard" className="shrink-0 flex items-center">
              <TarkaLogo header />
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <NewYearNavbarBadge />
            {headerGoldRates && headerGoldRates.r24 > 0 && (
              <Link
                href="/gold-loans"
                title="Live Society Gold Valuation Rates"
                className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-amber-200/90 bg-amber-50/75 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 transition-colors"
              >
                <Coins className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span className="font-bold">20K: ₹{headerGoldRates.r24.toLocaleString("en-IN")}/g</span>
                <span className="hidden xl:inline text-amber-400">•</span>
                <span className="hidden xl:inline">22K: ₹{headerGoldRates.r22.toLocaleString("en-IN")}/g</span>
                <span className="hidden 2xl:inline text-amber-400">•</span>
                <span className="hidden 2xl:inline">18K: ₹{headerGoldRates.r18.toLocaleString("en-IN")}/g</span>
              </Link>
            )}
            {nowLabel && (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border-light bg-slate-50 text-xs font-semibold text-neutral-700 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-primary-600 shrink-0" />
                <span>{nowLabel}</span>
              </div>
            )}
            <RoleSwitcher />
            <LanguageSwitcher />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 w-full">{children}</main>
      </div>
    </div>
  );
}

export default DashboardLayout;
