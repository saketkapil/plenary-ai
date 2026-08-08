/**
 * components/decisions/DecisionStatistics.tsx
 *
 * Overview stat cards for the Decision Center:
 *   - Total Decisions
 *   - By type breakdown (top 3)
 *   - Unique Speakers
 *   - Most Active Speaker
 *
 * Pure presentation.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Lightbulb,
  Users,
  TrendingUp,
  BarChart3,
} from "lucide-react";
import type { DecisionStats } from "@/types/decision";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecisionStatisticsProps {
  readonly stats: DecisionStats;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------

interface StatCardProps {
  readonly icon: React.ElementType;
  readonly iconBg: string;
  readonly iconColor: string;
  readonly value: string | number;
  readonly label: string;
  readonly sublabel?: string;
}

function StatCard({
  icon: Icon,
  iconBg,
  iconColor,
  value,
  label,
  sublabel,
}: StatCardProps) {
  return (
    <Card
      className={cn(
        "group rounded-xl border border-slate-200 bg-white shadow-sm",
        "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300"
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105",
              iconBg
            )}
            aria-hidden="true"
          >
            <Icon className={cn("h-[18px] w-[18px]", iconColor)} />
          </div>
          <span
            className={cn(
              "text-2xl font-bold tabular-nums",
              value === 0 ? "text-slate-400" : "text-slate-900"
            )}
          >
            {value}
          </span>
        </div>
        <div className="mt-3">
          <p className="text-sm font-medium text-slate-700">{label}</p>
          {sublabel && (
            <p className="mt-0.5 text-xs text-slate-400 truncate">{sublabel}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <Skeleton className="h-7 w-8" />
            </div>
            <div className="mt-3 space-y-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function DecisionStatistics({
  stats,
  isLoading = false,
}: DecisionStatisticsProps) {
  if (isLoading) return <StatsSkeleton />;

  const topType = Object.entries(stats.byType).sort(
    ([, a], [, b]) => b - a
  )[0];

  const cards: StatCardProps[] = [
    {
      icon: Lightbulb,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-600",
      value: stats.total,
      label: "Total Decisions",
      sublabel: stats.total === 1 ? "decision recorded" : "decisions recorded",
    },
    {
      icon: BarChart3,
      iconBg: "bg-indigo-50",
      iconColor: "text-indigo-600",
      value: topType ? topType[1] : 0,
      label: "Most Common Type",
      sublabel: topType
        ? `${topType[0].charAt(0).toUpperCase() + topType[0].slice(1)}`
        : "—",
    },
    {
      icon: Users,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
      value: stats.uniqueSpeakers,
      label: "Speakers Involved",
      sublabel:
        stats.uniqueSpeakers === 1
          ? "participant made decisions"
          : "participants made decisions",
    },
    {
      icon: TrendingUp,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-600",
      value: stats.mostActive ? "1st" : "—",
      label: "Most Active",
      sublabel: stats.mostActive ?? "No speaker data",
    },
  ];

  return (
    <div
      className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      aria-label="Decision statistics"
    >
      {cards.map((card) => (
        <StatCard key={card.label} {...card} />
      ))}
    </div>
  );
}
