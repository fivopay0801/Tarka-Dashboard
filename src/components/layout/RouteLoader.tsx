"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export function RouteLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  const failsafeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentPathRef = useRef(pathname);

  useEffect(() => {
    currentPathRef.current = pathname;
    if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
    setVisible(false);
  }, [pathname]);

  // Show slim top progress bar immediately when clicking any internal Next.js <Link>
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

        if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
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
      if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-100 h-1 bg-primary-100/80 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-2/5 rounded-full bg-linear-to-r from-saffron-500 via-primary-600 to-emerald-500 animate-tarka-indeterminate" />
    </div>
  );
}
