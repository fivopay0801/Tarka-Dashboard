"use client";

import React, { useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { Card } from "./Card";

export interface TrendPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export interface TrendChartCardProps {
  title: string;
  subtitle: string;
  weeklyData: TrendPoint[];
  monthlyData: TrendPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
  valuePrefix?: string;
  valueSuffix?: string;
  icon?: React.ReactNode;
  iconBgClass?: string;
}

export function TrendChartCard({
  title,
  subtitle,
  weeklyData,
  monthlyData,
  primaryLabel,
  secondaryLabel,
  primaryColor = "#1D5BF2",
  secondaryColor = "#0B8A3E",
  valuePrefix = "",
  valueSuffix = "",
  icon,
  iconBgClass = "bg-blue-50 text-blue-700",
}: TrendChartCardProps) {
  const [granularity, setGranularity] = useState<"weekly" | "monthly">("monthly");
  const { t } = useLanguage();
  const uid = useId().replace(/:/g, "");
  const primaryGradId = `grad-p-${uid}`;
  const secondaryGradId = `grad-s-${uid}`;

  const data = granularity === "weekly" ? weeklyData : monthlyData;

  return (
    <Card className="rounded-2xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconBgClass}`}>
            {icon || <TrendingUp className="h-4 w-4" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-neutral-900">{title}</h2>
            <p className="text-xs text-neutral-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs font-semibold text-neutral-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: primaryColor }} />
              {primaryLabel}
            </span>
            {secondaryLabel && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: secondaryColor }} />
                {secondaryLabel}
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="Trend timeframe"
            className="inline-flex rounded-xl border border-border-light bg-neutral-100 p-0.5"
          >
            <button
              type="button"
              onClick={() => setGranularity("weekly")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                granularity === "weekly"
                  ? "bg-white text-primary-700 shadow-2xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              {t("common.weekly", "Weekly")}
            </button>
            <button
              type="button"
              onClick={() => setGranularity("monthly")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                granularity === "monthly"
                  ? "bg-white text-primary-700 shadow-2xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              {t("common.monthly", "Monthly")}
            </button>
          </div>
        </div>
      </div>

      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 12, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id={primaryGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={primaryColor} stopOpacity={0.25} />
                <stop offset="95%" stopColor={primaryColor} stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id={secondaryGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={secondaryColor} stopOpacity={0.22} />
                <stop offset="95%" stopColor={secondaryColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
            <YAxis
              width={95}
              tick={{ fontSize: 11, fill: "#475569" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${valuePrefix}${Number(v).toLocaleString("en-IN")}${valueSuffix}`}
            />
            <Tooltip
              formatter={(value: unknown) => `${valuePrefix}${Number(value ?? 0).toLocaleString("en-IN")}${valueSuffix}`}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid #E2E8F0",
                boxShadow: "0 10px 25px -5px rgba(15,23,42,0.12)",
              }}
            />
            <Area
              type="monotone"
              dataKey="primary"
              name={primaryLabel}
              stroke={primaryColor}
              strokeWidth={2.5}
              fill={`url(#${primaryGradId})`}
              dot={{ r: 3.5, fill: primaryColor }}
              activeDot={{ r: 5 }}
            />
            {secondaryLabel && (
              <Area
                type="monotone"
                dataKey="secondary"
                name={secondaryLabel}
                stroke={secondaryColor}
                strokeWidth={2.5}
                fill={`url(#${secondaryGradId})`}
                dot={{ r: 3.5, fill: secondaryColor }}
                activeDot={{ r: 5 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export default TrendChartCard;
