/**
 * components/intelligence/IntelligenceOverview.tsx
 *
 * Renders a grid of six statistic cards summarising key meeting intelligence
 * counts: Speakers, Transcript Length, Action Items, Decisions, Risks,
 * and Questions.
 *
 * Presentation-only: receives all values as typed props, no API knowledge.
 * Supports loading skeleton and empty/zero states per card.
 */

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  FileText,
  CheckSquare,
  Lightbulb,
  AlertTriangle,
  MessageCircleQuestion,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface IntelligenceOverviewProps {
  readonly speakers: number;
  readonly transcriptWords: number;
  readonly actionItems: number;
  readonly decisions: number;
  readonly risks: number;
  readonly questions: number;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Stat card definition
// ---------------------------------------------------------------------------

interface StatCardDef {
  readonly id: string;
  readonly label: string;
  readonly icon: React.ElementType;
  readonly iconColor: string;
  readonly iconBg: string;
  readonly getValue: (p: IntelligenceOverviewProps) => number;
  readonly subtitle: (value: number) => string;
}

const STAT_CARDS: readonly StatCardDef[] = [
  {
    id: "speakers",
    label: "Speakers",
    icon: Users,
    iconColor: "text-indigo-600",
    iconBg: "bg-indigo-50",
    getValue: (p) => p.speakers,
    subtitle: (v) => (v === 1 ? "participant" : "participants"),
  },
  {
    id: "transcript",
    label: "Transcript",
    icon: FileText,
    iconColor: "text-blue-600",
    iconBg: "bg-blue-50",
    getValue: (p) => p.transcriptWords,
    subtitle: (v) => (v === 1 ? "word" : "words"),
  },
  {
    id: "actions",
    label: "Action Items",
    icon: CheckSquare,
    iconColor: "text-emerald-600",
    iconBg: "bg-emerald-50",
    getValue: (p) => p.actionItems,
    subtitle: (v) => (v === 1 ? "item identified" : "items identified"),
  },
  {
    id: "decisions",
    label: "Decisions",
    icon: Lightbulb,
    iconColor: "text-amber-600",
    iconBg: "bg-amber-50",
    getValue: (p) => p.decisions,
    subtitle: (v) => (v === 1 ? "decision made" : "decisions made"),
  },
  {
    id: "risks",
    label: "Risks",
    icon: AlertTriangle,
    iconColor: "text-red-600",
    iconBg: "bg-red-50",
    getValue: (p) => p.risks,
    subtitle: (v) => (v === 1 ? "risk detected" : "risks detected"),
  },
  {
    id: "questions",
    label: "Questions",
    icon: MessageCircleQuestion,
    iconColor: "text-purple-600",
    iconBg: "bg-purple-50",
    getValue: (p) => p.questions,
    subtitle: (v) => (v === 1 ? "question captured" : "questions captured"),
  },
] as const;

// ---------------------------------------------------------------------------
// Number formatter
// ---------------------------------------------------------------------------

function formatCount(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return String(value);
}

// ---------------------------------------------------------------------------
// StatCard
// ---------------------------------------------------------------------------

interface StatCardProps {
  readonly def: StatCardDef;
  readonly value: number;
}

function StatCard({ def, value }: StatCardProps) {
  const Icon = def.icon;

  return (
    <Card
      className={cn(
        "group rounded-xl border border-slate-200 bg-white shadow-sm",
        "transition-all duration-200 ease-out",
        "hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300"
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          {/* Icon */}
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg",
              def.iconBg,
              "transition-transform duration-200 group-hover:scale-105"
            )}
            aria-hidden="true"
          >
            <Icon className={cn("h-4.5 w-4.5", def.iconColor)} size={18} />
          </div>

          {/* Value */}
          <span
            className={cn(
              "text-2xl font-bold tabular-nums text-slate-900",
              value === 0 && "text-slate-400"
            )}
            aria-label={`${value} ${def.label.toLowerCase()}`}
          >
            {formatCount(value)}
          </span>
        </div>

        {/* Label + subtitle */}
        <div className="mt-3">
          <p className="text-sm font-medium text-slate-700">{def.label}</p>
          <p className="mt-0.5 text-xs text-slate-400">{def.subtitle(value)}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function OverviewSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Loading overview statistics"
      aria-busy="true"
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <Card
          key={i}
          className="rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <Skeleton className="h-7 w-10" />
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

/**
 * IntelligenceOverview
 *
 * Six-card statistic grid showing meeting intelligence at a glance.
 * Responsive: 1-col mobile → 2-col tablet → 3-col desktop.
 */
export default function IntelligenceOverview(
  props: IntelligenceOverviewProps
) {
  const { isLoading = false } = props;

  if (isLoading) {
    return <OverviewSkeleton />;
  }

  return (
    <section
      aria-label="Meeting intelligence overview"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {STAT_CARDS.map((def) => (
        <StatCard key={def.id} def={def} value={def.getValue(props)} />
      ))}
    </section>
  );
}
