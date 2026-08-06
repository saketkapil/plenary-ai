/**
 * components/timeline/TimelineStatistics.tsx
 *
 * Compact stat row for Meeting Timeline:
 *   Total Events · Speakers · Duration · Most Active · Most Decisions
 *
 * Pure presentation.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CalendarRange,
  Users,
  Clock,
  TrendingUp,
  Lightbulb,
} from "lucide-react";
import { formatDuration } from "@/types/intelligence";
import type { TimelineStats } from "@/types/timeline";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TimelineStatisticsProps {
  readonly stats: TimelineStats;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Stat item
// ---------------------------------------------------------------------------

interface StatItemProps {
  readonly icon: React.ElementType;
  readonly iconBg: string;
  readonly iconColor: string;
  readonly value: string | number;
  readonly label: string;
  readonly sublabel?: string;
}

function StatItem({
  icon: Icon,
  iconBg,
  iconColor,
  value,
  label,
  sublabel,
}: StatItemProps) {
  return (
    <Card
      className={cn(
        "group rounded-xl border border-slate-200 bg-white shadow-sm",
        "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300"
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105",
              iconBg
            )}
            aria-hidden="true"
          >
            <Icon className={cn("h-4 w-4", iconColor)} />
          </div>
          <span
            className={cn(
              "text-xl font-bold tabular-nums",
              !value || value === "—" ? "text-slate-400" : "text-slate-900"
            )}
          >
            {value}
          </span>
        </div>
        <div className="mt-2.5">
          <p className="text-xs font-medium text-slate-700">{label}</p>
          {sublabel && (
            <p className="mt-0.5 text-[11px] text-slate-400 truncate">{sublabel}</p>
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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Card key={i} className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-6 w-8" />
            </div>
            <div className="mt-2.5 space-y-1">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-2.5 w-24" />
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

export default function TimelineStatistics({
  stats,
  isLoading = false,
}: TimelineStatisticsProps) {
  if (isLoading) return <StatsSkeleton />;

  const items: StatItemProps[] = [
    {
      icon: CalendarRange,
      iconBg: "bg-indigo-50",
      iconColor: "text-indigo-600",
      value: stats.totalEvents,
      label: "Total Events",
      sublabel: stats.totalEvents === 1 ? "event captured" : "events captured",
    },
    {
      icon: Users,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
      value: stats.totalSpeakers,
      label: "Speakers",
      sublabel:
        stats.totalSpeakers === 1
          ? "participant active"
          : "participants active",
    },
    {
      icon: Clock,
      iconBg: "bg-slate-100",
      iconColor: "text-slate-600",
      value: stats.durationSeconds
        ? formatDuration(stats.durationSeconds)
        : "—",
      label: "Duration",
      sublabel: "total meeting time",
    },
    {
      icon: TrendingUp,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-600",
      value: stats.mostActiveSpeaker ? "1st" : "—",
      label: "Most Active",
      sublabel: stats.mostActiveSpeaker ?? "No speaker data",
    },
    {
      icon: Lightbulb,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-600",
      value: stats.mostDecisions ? "1st" : "—",
      label: "Most Decisions",
      sublabel: stats.mostDecisions ?? "No decisions",
    },
  ];

  return (
    <div
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      aria-label="Timeline statistics"
    >
      {items.map((item) => (
        <StatItem key={item.label} {...item} />
      ))}
    </div>
  );
}
