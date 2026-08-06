/**
 * components/action-items/ActionStats.tsx
 *
 * Statistics overview cards for the Action Center.
 * Shows total, completed, pending, in-progress, high priority, overdue.
 *
 * Pure presentation — receives stats as props.
 */

import React from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  AlertTriangle,
  TrendingUp,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActionItemStats } from "@/types/action-item";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionStatsProps {
  readonly stats: ActionItemStats | undefined;
  readonly isLoading?: boolean;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Single stat card
// ---------------------------------------------------------------------------

interface StatCardProps {
  readonly label: string;
  readonly value: number | string;
  readonly icon: React.ReactNode;
  readonly gradient: string;
  readonly iconBg: string;
  readonly textColor: string;
  readonly subtitle?: string;
}

function StatCard({
  label,
  value,
  icon,
  gradient,
  iconBg,
  textColor,
  subtitle,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-white/20 p-4",
        "shadow-sm transition-all duration-200",
        "hover:shadow-md hover:-translate-y-0.5",
        gradient
      )}
    >
      {/* Background decoration */}
      <div
        className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full opacity-20 blur-xl"
        aria-hidden="true"
        style={{ background: "currentColor" }}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <p className="text-xs font-medium text-white/70 truncate">{label}</p>
          <p className={cn("text-2xl font-bold tabular-nums", textColor)}>
            {value}
          </p>
          {subtitle && (
            <p className="text-[10px] font-medium text-white/60 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
            iconBg
          )}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2 flex-1">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-2.5 w-20" />
        </div>
        <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ActionStats({
  stats,
  isLoading = false,
  className,
}: ActionStatsProps) {
  if (isLoading) {
    return (
      <div
        className={cn(
          "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6",
          className
        )}
        aria-busy="true"
        aria-label="Loading statistics"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  if (!stats) return null;

  const cards: StatCardProps[] = [
    {
      label: "Total Tasks",
      value: stats.total,
      icon: <ListChecks className="h-5 w-5 text-white" aria-hidden="true" />,
      gradient: "bg-gradient-to-br from-indigo-500 to-indigo-600",
      iconBg: "bg-white/20",
      textColor: "text-white",
    },
    {
      label: "Completed",
      value: stats.done,
      icon: <CheckCircle2 className="h-5 w-5 text-white" aria-hidden="true" />,
      gradient: "bg-gradient-to-br from-emerald-500 to-emerald-600",
      iconBg: "bg-white/20",
      textColor: "text-white",
      subtitle: `${stats.completion_rate}% completion rate`,
    },
    {
      label: "Pending",
      value: stats.open,
      icon: <Clock className="h-5 w-5 text-white" aria-hidden="true" />,
      gradient: "bg-gradient-to-br from-slate-500 to-slate-600",
      iconBg: "bg-white/20",
      textColor: "text-white",
    },
    {
      label: "In Progress",
      value: stats.in_progress,
      icon: <Loader2 className="h-5 w-5 text-white animate-spin" aria-hidden="true" />,
      gradient: "bg-gradient-to-br from-blue-500 to-blue-600",
      iconBg: "bg-white/20",
      textColor: "text-white",
    },
    {
      label: "High Priority",
      value: stats.high_priority,
      icon: <TrendingUp className="h-5 w-5 text-white" aria-hidden="true" />,
      gradient: "bg-gradient-to-br from-orange-500 to-orange-600",
      iconBg: "bg-white/20",
      textColor: "text-white",
    },
    {
      label: "Overdue",
      value: stats.overdue,
      icon: <AlertTriangle className="h-5 w-5 text-white" aria-hidden="true" />,
      gradient:
        stats.overdue > 0
          ? "bg-gradient-to-br from-red-500 to-red-600"
          : "bg-gradient-to-br from-slate-400 to-slate-500",
      iconBg: "bg-white/20",
      textColor: "text-white",
    },
  ];

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6",
        className
      )}
      aria-label="Action item statistics"
    >
      {cards.map((card) => (
        <StatCard key={card.label} {...card} />
      ))}
    </div>
  );
}
