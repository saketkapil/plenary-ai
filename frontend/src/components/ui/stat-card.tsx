"use client";

import * as React from "react";
import Link from "next/link";
import { motion, type HTMLMotionProps } from "motion/react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { NumberTicker } from "./number-ticker";

export interface StatCardProps extends Omit<HTMLMotionProps<"div">, "children"> {
  title: string;
  value: string | number;
  href?: string;
  change?: number;
  changeLabel?: string;
  trend?: "up" | "down" | "neutral";
  icon?: React.ReactNode;
  description?: string;
  prefix?: string;
  suffix?: string;
  animated?: boolean;
  variant?: "default" | "glass" | "glow" | "gradient";
  sparklineData?: number[];
  children?: React.ReactNode;
}

export const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  (
    {
      title,
      value,
      href,
      change,
      changeLabel = "vs last period",
      trend,
      icon,
      description,
      prefix = "",
      suffix = "",
      animated = false,
      variant = "default",
      sparklineData,
      className,
      children,
      ...props
    },
    ref
  ) => {
    // Auto-detect trend if not explicitly provided
    const calculatedTrend =
      trend ?? (change !== undefined ? (change > 0 ? "up" : change < 0 ? "down" : "neutral") : undefined);

    const isNumeric = typeof value === "number";

    const cardContent = (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ y: -4, scale: 1.01, transition: { duration: 0.2 } }}
        whileTap={href ? { scale: 0.99 } : undefined}
        transition={{ duration: 0.3 }}
        className={cn(
          "group relative overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl transition-all duration-200 shadow-sm hover:border-amber-500/35 hover:shadow-md",
          variant === "glow" &&
            "hover:border-amber-500/40 hover:shadow-[0_12px_36px_rgba(180,83,9,0.15)]",
          variant === "glass" &&
            "bg-[var(--glass-bg)] border-[var(--glass-border)]",
          variant === "gradient" &&
            "bg-gradient-to-br from-[var(--bg-card)] to-[var(--bg-input)] border-[var(--border-color)]",
          href && "cursor-pointer hover:border-amber-500/45 hover:bg-amber-500/[0.02]",
          className
        )}
        {...props}
      >
        {/* Subtle top inner highlight for depth */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/25 to-transparent opacity-60" />

        {/* Header row: Title & Icon */}
        <div className="flex items-center justify-between gap-2.5">
          <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">{title}</span>
          {icon && (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] text-amber-400/90 group-hover:text-amber-300 group-hover:border-amber-500/40 group-hover:scale-105 transition-all duration-200 flex-shrink-0">
              {icon}
            </div>
          )}
        </div>

        {/* Value row */}
        <div className="mt-2 flex items-baseline gap-1">
          <div className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] group-hover:text-[#9b2c2c] dark:group-hover:text-amber-300 transition-colors">
            {animated && isNumeric ? (
              <NumberTicker
                value={value as number}
                prefix={prefix}
                suffix={suffix}
              />
            ) : (
              <span>
                {prefix}
                {value}
                {suffix}
              </span>
            )}
          </div>
        </div>

        {/* Trend / Change indicator */}
        {(change !== undefined || description) && (
          <div className="mt-1.5 flex items-center gap-2 text-xs">
            {calculatedTrend && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  calculatedTrend === "up" &&
                    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
                  calculatedTrend === "down" &&
                    "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
                  calculatedTrend === "neutral" &&
                    "bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]"
                )}
              >
                {calculatedTrend === "up" && <TrendingUp className="h-3 w-3" />}
                {calculatedTrend === "down" && <TrendingDown className="h-3 w-3" />}
                {calculatedTrend === "neutral" && <Minus className="h-3 w-3" />}
                {change !== undefined && (
                  <span>
                    {change > 0 ? "+" : ""}
                    {change}%
                  </span>
                )}
              </span>
            )}

            {description && (
              <span className="text-[11px] text-[var(--text-muted)] truncate">{description}</span>
            )}
          </div>
        )}

        {/* Optional sparkline mini bar */}
        {sparklineData && sparklineData.length > 0 && (
          <div className="mt-3 flex items-end gap-1 h-6 pt-2 border-t border-[var(--border-subtle)]">
            {sparklineData.map((val, idx) => {
              const max = Math.max(...sparklineData);
              const heightPct = max > 0 ? Math.max((val / max) * 100, 15) : 15;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-sm bg-amber-500/30 group-hover:bg-amber-500/50 transition-colors"
                  style={{ height: `${heightPct}%` }}
                />
              );
            })}
          </div>
        )}

        {children}
      </motion.div>
    );

    if (href) {
      return (
        <Link href={href} className="block no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-2xl">
          {cardContent}
        </Link>
      );
    }

    return cardContent;
  }
);

StatCard.displayName = "StatCard";
