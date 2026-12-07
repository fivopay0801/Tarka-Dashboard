import React from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StatsCardProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  description?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
  iconContainerClassName?: string;
}

export function StatsCard({
  title,
  value,
  icon,
  trend,
  description,
  prefix,
  suffix,
  className,
  iconContainerClassName,
}: StatsCardProps) {
  const valueStr = typeof value === "number" ? value.toLocaleString("en-IN") : value;

  return (
    <div
      className={cn(
        "bg-white rounded-stripe-lg border border-border-light p-5 shadow-xs hover:shadow-stripe transition-shadow flex flex-col justify-between h-full",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 leading-snug">
          {title}
        </p>
        {icon && (
          <div
            className={cn(
              "w-9 h-9 rounded-xl flex items-center justify-center border shrink-0",
              iconContainerClassName || "bg-primary-50 border-primary-100 text-primary-600"
            )}
          >
            {icon}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-baseline gap-1 flex-wrap">
          {prefix && <span className="text-base font-bold text-neutral-400">{prefix}</span>}
          <p className="text-2xl font-extrabold text-neutral-900 tracking-tight">{valueStr}</p>
          {suffix && <span className="text-sm font-semibold text-neutral-500">{suffix}</span>}
        </div>

        {(trend || description) && (
          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-bold",
                  trend.isPositive ? "text-success-600" : "text-error-600"
                )}
              >
                {trend.isPositive ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                {Math.abs(trend.value)}%
              </span>
            )}
            {description && <span className="text-xs text-neutral-500 font-medium">{description}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export default StatsCard;
