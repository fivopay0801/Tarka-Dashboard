"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { PageLoader } from "@/components/ui/PageLoader";

const ROUTE_LABELS: Array<{ prefix: string; label: string }> = [
  { prefix: "/dashboard", label: "Loading Dashboard..." },
  { prefix: "/customers", label: "Loading Customers & KYC..." },
  { prefix: "/shares", label: "Loading Share Purchase..." },
  { prefix: "/deposits", label: "Loading Fixed Deposits..." },
  { prefix: "/gold-loans/", label: "Loading Loan Schedule..." },
  { prefix: "/gold-loans", label: "Loading Gold Loans..." },
  { prefix: "/disbursements", label: "Loading Loan Disbursement..." },
  { prefix: "/notifications", label: "Loading Customer Updates..." },
  { prefix: "/ledger", label: "Loading Ledger..." },
  { prefix: "/reports", label: "Loading Reports & Exports..." },
  { prefix: "/employees", label: "Loading Employees..." },
  { prefix: "/rbac", label: "Loading RBAC Matrix..." },
  { prefix: "/login", label: "Loading Staff Sign In..." },
];

function getLabelForPath(path: string): string {
  const matched = ROUTE_LABELS.find((item) => path === item.prefix || path.startsWith(item.prefix));
  return matched ? matched.label : "Loading page...";
}

export function RouteLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [label, setLabel] = useState(() => getLabelForPath(pathname));

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failsafeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentPathRef = useRef(pathname);

  useEffect(() => {
    currentPathRef.current = pathname;
  }, [pathname]);

  // Immediate feedback when clicking any internal Next.js <Link>
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
        return;
      }

      try {
        const url = new URL(anchor.href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        if (url.pathname === currentPathRef.current) return;

        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);

        setLabel(getLabelForPath(url.pathname));
        setVisible(true);

        failsafeTimerRef.current = setTimeout(() => {
          setVisible(false);
        }, 5000);
      } catch {
        // ignore invalid href
      }
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, []);

  // Show smoothly on every route arrival & initial load, then clear cleanly
  useEffect(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);

    setLabel(getLabelForPath(pathname));
    setVisible(true);

    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
    }, 380);

    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
    };
  }, [pathname]);

  if (!visible) return null;

  return <PageLoader variant="overlay" label={label} />;
}
