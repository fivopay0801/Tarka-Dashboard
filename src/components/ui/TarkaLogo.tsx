"use client";

import React, { useEffect, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { cn } from "@/lib/utils";

export interface TarkaLogoProps {
  variant?: "auto" | "en" | "mr";
  className?: string;
  compact?: boolean;
  header?: boolean;
  iconOnly?: boolean;
}

export function TarkaLogo({
  variant = "auto",
  className,
  compact = false,
  header = false,
  iconOnly = false,
}: TarkaLogoProps) {
  const { language } = useLanguage();
  const useDevanagari = variant === "mr" || (variant === "auto" && (language === "mr" || language === "hi"));
  const src = useDevanagari ? "/images/tarka-logo-mr.jpg" : "/images/tarka-logo-en.jpg";
  const alt = useDevanagari
    ? "तारका अर्बन को.ऑपरेटिव्ह क्रेडिट सोसायटी लि."
    : "Tarka Urban Co-op Credit Society Ltd.";

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (iconOnly) {
    return (
      <div
        className={cn(
          "inline-flex items-center justify-center w-10 h-10 rounded-xl bg-primary-50 border border-primary-100",
          className
        )}
        title={alt}
      >
        <svg viewBox="0 0 40 40" className="h-7 w-7" aria-label={alt}>
          <path d="M5 10C13 6 24 7 31 14H8L5 10Z" fill="#E67E17" />
          <circle cx="17" cy="20" r="4.5" stroke="#153A8A" strokeWidth="2.5" fill="none" />
          <path d="M7 27H30C26 33 15 36 6 31L7 27Z" fill="#0B8A3E" />
          <path d="M27 32L33 38" stroke="#0B8A3E" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (imgFailed) {
    return (
      <div className={cn("inline-flex items-center gap-2 bg-white rounded-stripe px-1.5 py-1", className)}>
        <svg viewBox="0 0 40 40" className={compact ? "h-8 w-8 shrink-0" : "h-10 w-10 shrink-0"} aria-hidden="true">
          <path d="M5 10C13 6 24 7 31 14H8L5 10Z" fill="#E67E17" />
          <circle cx="17" cy="20" r="4.5" stroke="#153A8A" strokeWidth="2.5" fill="none" />
          <path d="M7 27H30C26 33 15 36 6 31L7 27Z" fill="#0B8A3E" />
          <path d="M27 32L33 38" stroke="#0B8A3E" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="leading-tight">
          <p className={cn("font-black tracking-tight text-primary-600", compact ? "text-base" : "text-lg")}>
            {useDevanagari ? "तारका" : "TARKA"}
          </p>
          <p className="text-[9px] font-bold text-neutral-600 uppercase tracking-tight">
            {useDevanagari ? "अर्बन को.ऑप. क्रेडिट सोसायटी लि." : "Urban Co-op Credit Society Ltd."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex items-center justify-center bg-white rounded-stripe overflow-hidden",
        header && "h-12 sm:h-14 w-44 sm:w-52 justify-start",
        className
      )}
    >
      <img
        src={src}
        alt={alt}
        onError={() => setImgFailed(true)}
        className={cn(
          "object-contain select-none",
          header
            ? "h-12 sm:h-14 w-auto scale-[1.55] origin-left"
            : compact
            ? "h-14 w-full max-w-56 scale-110"
            : "h-20 w-auto max-w-80 scale-110"
        )}
      />
    </div>
  );
}

export default TarkaLogo;
