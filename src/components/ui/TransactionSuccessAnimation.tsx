"use client";

import React, { useEffect } from "react";

interface TransactionSuccessAnimationProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  amount?: string;
  onClose: () => void;
  autoCloseMs?: number;
}

const CONFETTI_DOTS = [
  { x: "-52px", y: "-42px", color: "bg-emerald-400", delay: "0ms" },
  { x: "54px", y: "-38px", color: "bg-amber-400", delay: "60ms" },
  { x: "-62px", y: "10px", color: "bg-sky-400", delay: "100ms" },
  { x: "64px", y: "12px", color: "bg-violet-400", delay: "80ms" },
  { x: "-38px", y: "48px", color: "bg-amber-300", delay: "120ms" },
  { x: "42px", y: "46px", color: "bg-emerald-300", delay: "140ms" },
  { x: "0px", y: "-60px", color: "bg-teal-400", delay: "40ms" },
];

export function TransactionSuccessAnimation({
  isOpen,
  title,
  subtitle,
  amount,
  onClose,
  autoCloseMs = 2600,
}: TransactionSuccessAnimationProps) {
  useEffect(() => {
    if (!isOpen || autoCloseMs <= 0) return;
    const timer = setTimeout(onClose, autoCloseMs);
    return () => clearTimeout(timer);
  }, [isOpen, autoCloseMs, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
      role="status"
      aria-live="polite"
    >
      <style jsx>{`
        @keyframes drawCheck {
          0% {
            stroke-dashoffset: 40;
          }
          100% {
            stroke-dashoffset: 0;
          }
        }
        @keyframes popBurst {
          0% {
            transform: translate(0, 0) scale(0);
            opacity: 1;
          }
          70% {
            opacity: 1;
          }
          100% {
            transform: translate(var(--tx), var(--ty)) scale(1);
            opacity: 0;
          }
        }
        @keyframes shrinkBar {
          from {
            width: 100%;
          }
          to {
            width: 0%;
          }
        }
        .check-path {
          stroke-dasharray: 40;
          stroke-dashoffset: 40;
          animation: drawCheck 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.15s forwards;
        }
        .confetti-dot {
          animation: popBurst 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .progress-bar {
          animation: shrinkBar ${autoCloseMs}ms linear forwards;
        }
      `}</style>

      <div
        className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-emerald-200/80 bg-white p-7 text-center shadow-2xl animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-x-0 top-0 h-1.5 bg-linear-to-r from-emerald-400 via-teal-500 to-emerald-600" />

        <div className="relative mx-auto mb-5 flex h-24 w-24 items-center justify-center">
          <span className="absolute inset-1 rounded-full bg-emerald-400/20 animate-ping" />
          <span className="absolute inset-3 rounded-full bg-emerald-100/80" />

          {CONFETTI_DOTS.map((dot, idx) => (
            <span
              key={idx}
              className={`confetti-dot absolute h-2.5 w-2.5 rounded-full ${dot.color}`}
              style={
                {
                  "--tx": dot.x,
                  "--ty": dot.y,
                  animationDelay: dot.delay,
                } as React.CSSProperties
              }
            />
          ))}

          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-linear-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/35">
            <svg
              viewBox="0 0 36 36"
              className="h-9 w-9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 18.5L15.5 25L27 12" className="check-path" />
            </svg>
          </span>
        </div>

        <h3 className="text-lg font-extrabold tracking-tight text-neutral-900">{title}</h3>

        {amount && (
          <div className="mt-2.5 inline-flex items-center rounded-2xl bg-emerald-50 px-4 py-1.5 border border-emerald-200/70">
            <span className="text-2xl font-black tracking-tight text-emerald-700">{amount}</span>
          </div>
        )}

        {subtitle && (
          <p className="mt-2.5 text-xs font-medium text-neutral-500">{subtitle}</p>
        )}

        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-neutral-100">
          <div className="progress-bar h-full rounded-full bg-emerald-500/80" />
        </div>
      </div>
    </div>
  );
}
