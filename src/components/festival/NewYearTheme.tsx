"use client";

import React, { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";

/**
 * Toggle this flag to `false` (or remove the imports in DashboardLayout & dashboard/page)
 * to cleanly detach the New Year festival theme later.
 */
export const ENABLE_NEW_YEAR_THEME = true;

const FIREWORK_COLORS = [
  "#FBBF24", // Gold
  "#FDE047", // Bright Champagne
  "#38BDF8", // Sky Cyan
  "#F43F5E", // Crimson Rose
  "#34D399", // Emerald
  "#A78BFA", // Royal Violet
  "#FB923C", // Amber Flame
];

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  color: string;
  size: number;
}

function useFireworksCanvas(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  options: { spawnIntervalMs: number; sparkCount: number; maxAlpha: number; sparkSize: number }
) {
  const { spawnIntervalMs, sparkCount, maxAlpha, sparkSize } = options;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const launchRocket = () => {
      if (width <= 0 || height <= 0) return;
      const x = width * (0.12 + Math.random() * 0.76);
      const targetY = height * (0.15 + Math.random() * 0.42);
      const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      rockets.push({
        x,
        y: height + 6,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -(Math.sqrt(2 * 0.14 * Math.max(40, height - targetY)) + 0.5),
        targetY,
        color,
      });
    };

    const burst = (x: number, y: number, primaryColor: string) => {
      const secondaryColor =
        FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      for (let i = 0; i < sparkCount; i++) {
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.25;
        const speed = 1.4 + Math.random() * 3.8;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: maxAlpha,
          decay: 0.014 + Math.random() * 0.014,
          color: i % 3 === 0 ? secondaryColor : primaryColor,
          size: sparkSize * (0.75 + Math.random() * 0.65),
        });
      }
    };

    // Launch one immediately so user sees fireworks right away
    launchRocket();
    const launcherId = setInterval(launchRocket, spawnIntervalMs);

    const tick = () => {
      // Fade previous frame cleanly on transparent canvas
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.14;

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.shadowColor = r.color;
        ctx.shadowBlur = 8;
        ctx.fill();

        if (r.vy >= 0 || r.y <= r.targetY) {
          burst(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.975;
        s.vy = s.vy * 0.975 + 0.055;
        s.alpha -= s.decay;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = s.alpha;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.restore();
      }

      ctx.shadowBlur = 0;
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      clearInterval(launcherId);
      window.removeEventListener("resize", resize);
    };
  }, [canvasRef, spawnIntervalMs, sparkCount, maxAlpha, sparkSize]);
}

function getNewYearState(now: Date) {
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const currentYear = now.getFullYear();

  if (month === 11) {
    const targetYear = currentYear + 1;
    const jan1 = new Date(targetYear, 0, 1, 0, 0, 0, 0);
    const diffMs = Math.max(0, jan1.getTime() - now.getTime());
    const totalMinutes = Math.floor(diffMs / 60_000);
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
    const mins = totalMinutes % 60;
    return {
      isAdvance: true,
      targetYear,
      days,
      hours,
      mins,
    };
  }

  return {
    isAdvance: false,
    targetYear: currentYear,
    days: 0,
    hours: 0,
    mins: 0,
  };
}

function useNewYearState() {
  const [state, setState] = useState(() => getNewYearState(new Date()));

  useEffect(() => {
    const id = setInterval(() => {
      setState(getNewYearState(new Date()));
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  return state;
}

function NewYearStyles() {
  return (
    <style>{`
      @keyframes tarka-ny-pulse {
        0%, 100% {
          opacity: 0.45;
          transform: scale(0.92);
        }
        50% {
          opacity: 1;
          transform: scale(1.08);
        }
      }
      @keyframes tarka-ny-shimmer {
        0% {
          background-position: -200% 0;
        }
        100% {
          background-position: 200% 0;
        }
      }
      .tarka-ny-pulse {
        animation: tarka-ny-pulse 2.2s ease-in-out infinite;
      }
      .tarka-ny-shimmer-line {
        background: linear-gradient(90deg, transparent, #F59E0B, #FDE68A, #38BDF8, #F43F5E, #F59E0B, transparent);
        background-size: 200% 100%;
        animation: tarka-ny-shimmer 4s linear infinite;
      }
    `}</style>
  );
}

/**
 * Full-viewport non-blocking Fireworks (patakha) canvas overlay.
 */
export function NewYearCelebrationOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useFireworksCanvas(canvasRef, {
    spawnIntervalMs: 1800,
    sparkCount: 34,
    maxAlpha: 0.78,
    sparkSize: 2.2,
  });

  if (!ENABLE_NEW_YEAR_THEME) return null;

  return (
    <>
      <NewYearStyles />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </>
  );
}

/**
 * Sleek animated champagne-gold shimmer line at the top of the navbar.
 */
export function NewYearNavbarLights() {
  if (!ENABLE_NEW_YEAR_THEME) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 right-0 h-[2.5px] tarka-ny-shimmer-line"
    />
  );
}

/**
 * Luxury midnight-navy & champagne-gold New Year pill in the navbar.
 */
export function NewYearNavbarBadge() {
  const { isAdvance, targetYear } = useNewYearState();
  if (!ENABLE_NEW_YEAR_THEME) return null;

  return (
    <div
      title={isAdvance ? `Advance Happy New Year ${targetYear}!` : `Happy New Year ${targetYear}!`}
      className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-300/80 bg-[#0B1B3A] text-amber-100 text-[11px] font-bold shadow-xs"
    >
      <Sparkles className="h-3 w-3 text-amber-300 tarka-ny-pulse" />
      <span className="bg-linear-to-r from-amber-200 via-yellow-100 to-amber-300 bg-clip-text text-transparent font-extrabold tracking-wide">
        {isAdvance ? `Advance ${targetYear}` : `Happy New Year ${targetYear}`}
      </span>
      <span className="text-xs leading-none">{isAdvance ? "🎆" : "🥂"}</span>
    </div>
  );
}

/**
 * Sleek Midnight-Navy & Champagne-Gold New Year Banner with live Fireworks canvas.
 */
export function NewYearDashboardBanner() {
  const { isAdvance, targetYear, days, hours, mins } = useNewYearState();
  const bannerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useFireworksCanvas(bannerCanvasRef, {
    spawnIntervalMs: 1100,
    sparkCount: 40,
    maxAlpha: 0.95,
    sparkSize: 2.3,
  });

  if (!ENABLE_NEW_YEAR_THEME) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-400/40 bg-linear-to-r from-[#061229] via-[#0F2557] to-[#1D1147] px-5 py-4 sm:px-6 sm:py-5 text-white shadow-stripe">
      {/* Live Fireworks Canvas inside the dark banner */}
      <canvas
        ref={bannerCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Subtle top gold shimmer hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] tarka-ny-shimmer-line"
      />

      {/* Soft ambient champagne-gold glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/15 blur-2xl"
      />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {/* Metallic Gold Year Emblem */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-300/50 bg-[#071530]/80 px-3.5 py-2.5 backdrop-blur-xs shrink-0 shadow-xs">
            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-200/90">
              {isAdvance ? "Coming" : "Welcome"}
            </span>
            <span className="text-xl font-black tracking-tight bg-linear-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent leading-none mt-0.5">
              {targetYear}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white drop-shadow-xs">
                {isAdvance
                  ? `Wishing You a Happy New Year ${targetYear} in Advance!`
                  : `Happy New Year ${targetYear}!`}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/45 bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 backdrop-blur-xs">
                <Sparkles className="h-2.5 w-2.5" />
                {isAdvance ? "New Year Eve Countdown" : `Celebration ${targetYear}`}
              </span>
            </div>
            <p className="text-xs text-blue-100/90 max-w-2xl">
              {isAdvance
                ? `Stepping into ${targetYear} together — wishing every Tarka Urban Co-op Credit Society member & staff growth, trust, and prosperity.`
                : `May ${targetYear} bring new milestones, shared trust, and prosperity to every Tarka Urban Co-op Credit Society member & staff!`}
            </p>
          </div>
        </div>

        {/* Right Countdown / Welcome Glass Tiles */}
        {isAdvance ? (
          <div className="flex items-center gap-2 shrink-0 select-none">
            {[
              { val: String(days).padStart(2, "0"), lbl: "Days" },
              { val: String(hours).padStart(2, "0"), lbl: "Hrs" },
              { val: String(mins).padStart(2, "0"), lbl: "Min" },
            ].map((item) => (
              <div
                key={item.lbl}
                className="flex flex-col items-center justify-center w-13 rounded-xl border border-amber-300/25 bg-[#071530]/75 py-1.5 backdrop-blur-xs"
              >
                <span className="text-sm font-black tabular-nums text-amber-200 leading-tight">
                  {item.val}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-wider text-blue-200/85">
                  {item.lbl}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-300/40 bg-[#071530]/75 px-4 py-2 backdrop-blur-xs shrink-0 select-none">
            <span className="text-base leading-none">🎆</span>
            <span className="text-xs font-extrabold text-amber-200">
              Cheers to {targetYear}!
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
