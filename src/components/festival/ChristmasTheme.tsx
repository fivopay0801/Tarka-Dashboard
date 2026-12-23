"use client";

import React from "react";
import { Snowflake, Sparkles } from "lucide-react";

/**
 * Toggle this flag to `false` (or remove the imports in DashboardLayout & dashboard/page)
 * to cleanly detach the Christmas festival theme after the holidays.
 */
export const ENABLE_CHRISTMAS_THEME = true;

interface FlakeConfig {
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  kind: "crystal" | "dot";
  sway: "left" | "right";
}

const SNOWFLAKES: FlakeConfig[] = [
  { left: "2%", size: 15, duration: "10.5s", delay: "0s", opacity: 0.9, kind: "crystal", sway: "right" },
  { left: "5%", size: 6, duration: "8.5s", delay: "-3s", opacity: 0.85, kind: "dot", sway: "left" },
  { left: "8%", size: 18, duration: "13s", delay: "-5s", opacity: 0.85, kind: "crystal", sway: "right" },
  { left: "11%", size: 7, duration: "9.2s", delay: "-1.5s", opacity: 0.8, kind: "dot", sway: "left" },
  { left: "14%", size: 13, duration: "11s", delay: "-7s", opacity: 0.9, kind: "crystal", sway: "right" },
  { left: "18%", size: 20, duration: "15s", delay: "-2s", opacity: 0.8, kind: "crystal", sway: "left" },
  { left: "21%", size: 6, duration: "8.8s", delay: "-6s", opacity: 0.85, kind: "dot", sway: "right" },
  { left: "24%", size: 15, duration: "12s", delay: "-4s", opacity: 0.9, kind: "crystal", sway: "left" },
  { left: "28%", size: 8, duration: "9.5s", delay: "-8s", opacity: 0.8, kind: "dot", sway: "right" },
  { left: "31%", size: 17, duration: "13.5s", delay: "-1s", opacity: 0.85, kind: "crystal", sway: "left" },
  { left: "35%", size: 12, duration: "10s", delay: "-5.5s", opacity: 0.9, kind: "crystal", sway: "right" },
  { left: "38%", size: 6, duration: "8.2s", delay: "-2.5s", opacity: 0.85, kind: "dot", sway: "left" },
  { left: "42%", size: 19, duration: "14.5s", delay: "-9s", opacity: 0.8, kind: "crystal", sway: "right" },
  { left: "45%", size: 14, duration: "11.5s", delay: "-3.5s", opacity: 0.9, kind: "crystal", sway: "left" },
  { left: "48%", size: 7, duration: "9s", delay: "-6.5s", opacity: 0.85, kind: "dot", sway: "right" },
  { left: "52%", size: 16, duration: "12.8s", delay: "-0.8s", opacity: 0.85, kind: "crystal", sway: "left" },
  { left: "55%", size: 12, duration: "10.2s", delay: "-4.8s", opacity: 0.9, kind: "crystal", sway: "right" },
  { left: "59%", size: 6, duration: "8.6s", delay: "-7.2s", opacity: 0.85, kind: "dot", sway: "left" },
  { left: "62%", size: 21, duration: "15.5s", delay: "-2.2s", opacity: 0.8, kind: "crystal", sway: "right" },
  { left: "65%", size: 14, duration: "11.8s", delay: "-5.8s", opacity: 0.9, kind: "crystal", sway: "left" },
  { left: "68%", size: 7, duration: "9.4s", delay: "-1.2s", opacity: 0.85, kind: "dot", sway: "right" },
  { left: "71%", size: 17, duration: "13.2s", delay: "-8.4s", opacity: 0.85, kind: "crystal", sway: "left" },
  { left: "74%", size: 13, duration: "10.6s", delay: "-3.8s", opacity: 0.9, kind: "crystal", sway: "right" },
  { left: "78%", size: 6, duration: "8.4s", delay: "-6.2s", opacity: 0.85, kind: "dot", sway: "left" },
  { left: "81%", size: 19, duration: "14.2s", delay: "-0.5s", opacity: 0.8, kind: "crystal", sway: "right" },
  { left: "84%", size: 14, duration: "11.4s", delay: "-4.2s", opacity: 0.9, kind: "crystal", sway: "left" },
  { left: "87%", size: 8, duration: "9.6s", delay: "-7.8s", opacity: 0.85, kind: "dot", sway: "right" },
  { left: "90%", size: 16, duration: "12.4s", delay: "-2.8s", opacity: 0.85, kind: "crystal", sway: "left" },
  { left: "93%", size: 12, duration: "10.1s", delay: "-5.2s", opacity: 0.9, kind: "crystal", sway: "right" },
  { left: "96%", size: 7, duration: "8.9s", delay: "-1.8s", opacity: 0.85, kind: "dot", sway: "left" },
  { left: "98%", size: 15, duration: "12.1s", delay: "-6.8s", opacity: 0.85, kind: "crystal", sway: "right" },
];

const FAIRY_BULBS = [
  "#EF4444",
  "#FBBF24",
  "#10B981",
  "#38BDF8",
  "#F43F5E",
  "#F59E0B",
  "#22C55E",
  "#60A5FA",
  "#EF4444",
  "#FBBF24",
  "#10B981",
  "#38BDF8",
  "#F43F5E",
  "#F59E0B",
  "#22C55E",
  "#60A5FA",
  "#EF4444",
  "#FBBF24",
  "#10B981",
  "#38BDF8",
  "#F43F5E",
  "#F59E0B",
];

function ChristmasStyles() {
  return (
    <style>{`
      @keyframes tarka-snowfall-right {
        0% {
          transform: translate3d(0, -10vh, 0) rotate(0deg);
        }
        50% {
          transform: translate3d(26px, 50vh, 0) rotate(180deg);
        }
        100% {
          transform: translate3d(-14px, 108vh, 0) rotate(360deg);
        }
      }
      @keyframes tarka-snowfall-left {
        0% {
          transform: translate3d(0, -10vh, 0) rotate(0deg);
        }
        50% {
          transform: translate3d(-24px, 50vh, 0) rotate(-180deg);
        }
        100% {
          transform: translate3d(16px, 108vh, 0) rotate(-360deg);
        }
      }
      @keyframes tarka-twinkle {
        0%, 100% {
          opacity: 1;
          transform: scale(1);
        }
        50% {
          opacity: 0.35;
          transform: scale(0.8);
        }
      }
      @keyframes tarka-sway {
        0%, 100% {
          transform: rotate(-5deg);
        }
        50% {
          transform: rotate(5deg);
        }
      }
      .tarka-snowflake-right {
        animation-name: tarka-snowfall-right;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        will-change: transform;
      }
      .tarka-snowflake-left {
        animation-name: tarka-snowfall-left;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        will-change: transform;
      }
      .tarka-bulb {
        animation: tarka-twinkle 1.5s ease-in-out infinite;
      }
      .tarka-sway {
        transform-origin: top center;
        animation: tarka-sway 3s ease-in-out infinite;
      }
    `}</style>
  );
}

/**
 * Full-viewport non-blocking snowfall overlay (pointer-events-none).
 * Uses crisp outlined snowflakes + glowing snow dots so they stay clearly visible
 * against both light surfaces and dark hero banners.
 */
export function ChristmasSnowfall() {
  if (!ENABLE_CHRISTMAS_THEME) return null;

  return (
    <>
      <ChristmasStyles />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
      >
        {SNOWFLAKES.map((flake, idx) =>
          flake.kind === "dot" ? (
            <span
              key={idx}
              className={
                flake.sway === "right"
                  ? "tarka-snowflake-right absolute -top-6 rounded-full bg-white shadow-[0_0_8px_rgba(56,189,248,0.85)] ring-1 ring-sky-200/80"
                  : "tarka-snowflake-left absolute -top-6 rounded-full bg-white shadow-[0_0_8px_rgba(56,189,248,0.85)] ring-1 ring-sky-200/80"
              }
              style={{
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                opacity: flake.opacity,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
              }}
            />
          ) : (
            <span
              key={idx}
              className={
                flake.sway === "right"
                  ? "tarka-snowflake-right absolute -top-8 text-sky-500/90"
                  : "tarka-snowflake-left absolute -top-8 text-sky-500/90"
              }
              style={{
                left: flake.left,
                fontSize: `${flake.size}px`,
                opacity: flake.opacity,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                textShadow: "0 0 6px rgba(255,255,255,0.95), 0 1px 3px rgba(14,165,233,0.45)",
              }}
            >
              ❄
            </span>
          )
        )}
      </div>
    </>
  );
}

/**
 * Festive fairy-lights strip for the top of the navbar.
 */
export function ChristmasNavbarLights() {
  if (!ENABLE_CHRISTMAS_THEME) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 right-0 h-3 flex items-start justify-around overflow-hidden px-3"
    >
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-linear-to-r from-emerald-700/40 via-amber-500/40 to-rose-700/40" />
      {FAIRY_BULBS.map((color, idx) => (
        <span
          key={idx}
          className="tarka-bulb relative mt-0.5 flex flex-col items-center"
          style={{ animationDelay: `${(idx % 5) * 0.3}s` }}
        >
          <span className="h-0.5 w-1 bg-neutral-500/60 rounded-t-xs" />
          <span
            className="h-2 w-1.5 rounded-full"
            style={{
              backgroundColor: color,
              boxShadow: `0 0 8px ${color}`,
            }}
          />
        </span>
      ))}
    </div>
  );
}

/**
 * Compact animated Christmas badge for the navbar right-side controls.
 */
export function ChristmasNavbarBadge() {
  if (!ENABLE_CHRISTMAS_THEME) return null;

  return (
    <div
      title="Merry Christmas & Happy Holidays!"
      className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-rose-200 bg-linear-to-r from-rose-50 via-amber-50/70 to-emerald-50 text-[11px] font-bold shadow-xs"
    >
      <span className="tarka-sway inline-block text-sm leading-none">🎄</span>
      <span className="bg-linear-to-r from-rose-700 via-amber-600 to-emerald-700 bg-clip-text text-transparent font-extrabold">
        Merry Christmas
      </span>
      <Snowflake className="h-3 w-3 text-sky-500 animate-spin" style={{ animationDuration: "6s" }} />
    </div>
  );
}

/**
 * Festive animated Christmas banner for the Dashboard page.
 */
export function ChristmasDashboardBanner() {
  if (!ENABLE_CHRISTMAS_THEME) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-emerald-300/60 bg-linear-to-r from-[#0B3B2E] via-[#14533C] to-[#881337] px-5 py-4 text-white shadow-stripe">
      {/* Top mini fairy lights inside banner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-2 flex items-start justify-around opacity-85 px-6"
      >
        {FAIRY_BULBS.slice(0, 14).map((color, idx) => (
          <span
            key={idx}
            className="tarka-bulb h-1.5 w-1.5 rounded-full mt-0.5"
            style={{
              backgroundColor: color,
              boxShadow: `0 0 8px ${color}`,
              animationDelay: `${(idx % 4) * 0.35}s`,
            }}
          />
        ))}
      </div>

      {/* Decorative background snowflakes & stars */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
        <span className="tarka-bulb absolute top-3 left-14 text-amber-300 text-xs">✦</span>
        <span className="tarka-bulb absolute bottom-2 left-1/3 text-sky-200 text-sm" style={{ animationDelay: "0.5s" }}>❄</span>
        <span className="tarka-bulb absolute top-3 right-1/3 text-amber-200 text-xs" style={{ animationDelay: "0.9s" }}>✦</span>
        <span className="tarka-bulb absolute bottom-2 right-20 text-rose-200 text-sm" style={{ animationDelay: "1.2s" }}>❄</span>
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="tarka-sway flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 border border-white/25 text-2xl shadow-xs shrink-0 backdrop-blur-xs">
            🎄
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-extrabold tracking-tight text-white">
                Merry Christmas &amp; Season&apos;s Greetings!
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                <Sparkles className="h-3 w-3" />
                Festive Edition
              </span>
            </div>
            <p className="text-xs text-emerald-100/95">
              Wishing all Tarka Urban Co-op Credit Society members &amp; staff joy, warmth, and prosperity.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2.5 rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 backdrop-blur-xs select-none">
          <span className="tarka-sway inline-block text-lg">🔔</span>
          <span className="inline-block text-lg animate-bounce" style={{ animationDuration: "2.2s" }}>🎁</span>
          <span className="tarka-sway inline-block text-lg" style={{ animationDelay: "0.6s" }}>⛄</span>
          <span className="text-xs font-bold text-amber-200 pl-1">Happy Holidays</span>
        </div>
      </div>
    </div>
  );
}
