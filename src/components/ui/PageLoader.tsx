"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface PageLoaderProps {
  variant?: "fullscreen" | "overlay" | "page";
  label?: string;
  sublabel?: string;
  children?: React.ReactNode;
}

export function PageLoader({
  variant = "fullscreen",
  label = "Loading workspace...",
  sublabel = "Tarka Urban Co-op Credit Society Ltd.",
  children,
}: PageLoaderProps) {
  const isOverlay = variant === "overlay";
  const isPage = variant === "page";

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center justify-center p-6",
        isPage
          ? "min-h-[65vh] w-full"
          : isOverlay
          ? "fixed inset-0 z-90 bg-slate-50/75 backdrop-blur-xs"
          : "fixed inset-0 z-90 bg-background-primary"
      )}
    >
      {/* Top full-width progress bar */}
      <div className="fixed top-0 left-0 right-0 z-100 h-1 bg-primary-100/80 overflow-hidden pointer-events-none">
        <div className="h-full w-2/5 rounded-full bg-linear-to-r from-saffron-500 via-primary-600 to-emerald-500 animate-tarka-indeterminate" />
      </div>

      {/* Centered loader card */}
      <div className="bg-white rounded-2xl border border-border-light shadow-stripe-lg px-8 py-7 flex flex-col items-center gap-4 text-center max-w-xs w-full">
        <div className="relative flex items-center justify-center">
          <span className="h-16 w-16 rounded-full border-[3px] border-primary-100 border-t-primary-600 animate-spin" />
          <div className="absolute h-11 w-11 rounded-xl bg-linear-to-br from-[#0F3389] to-[#1D5BF2] text-white text-xs font-black flex items-center justify-center shadow-sm">
            TU
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-extrabold text-neutral-900">{label}</p>
          <p className="text-[11px] font-medium text-neutral-500">{sublabel}</p>
        </div>

        <div className="w-44 h-1.5 rounded-full bg-neutral-100 overflow-hidden">
          <div className="h-full w-2/5 rounded-full bg-linear-to-r from-primary-600 to-emerald-500 animate-tarka-indeterminate" />
        </div>

        {children}
      </div>
    </div>
  );
}
