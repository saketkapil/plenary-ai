/**
 * components/intelligence/RecommendationCard.tsx
 *
 * Renders the full list of AI-generated smart recommendations in a
 * responsive two-column card grid with priority badges and category labels.
 *
 * Features:
 *   - Per-card: title, detail, priority badge, category chip, source citations
 *   - Priority colour system: high → orange, medium → amber, low → blue
 *   - Category icon mapping
 *   - Loading skeleton (mirrors final card layout)
 *   - Error state, empty state
 *
 * Presentation-only: receives all data via props.
 */

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Lightbulb,
  AlertCircle,
  FileX,
  ArrowUpCircle,
  MinusCircle,
  ArrowDownCircle,
  Shield,
  Users,
  MessageSquare,
  RotateCcw,
  Workflow,
} from "lucide-react";
import type { Recommendation, RecommendationCategory, Priority } from "@/types/intelligence";
import { EXTENDED_PRIORITY_STYLES } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RecommendationCardProps {
  readonly recommendations: readonly Recommendation[];
  readonly isLoading?: boolean;
  readonly errorMessage?: string | null;
}

// ---------------------------------------------------------------------------
// Priority config
// ---------------------------------------------------------------------------

interface PriorityConfig {
  readonly label: string;
  readonly icon: React.ElementType;
}

const PRIORITY_CONFIG: Record<Priority, PriorityConfig> = {
  high: { label: "High", icon: ArrowUpCircle },
  medium: { label: "Medium", icon: MinusCircle },
  low: { label: "Low", icon: ArrowDownCircle },
};

// ---------------------------------------------------------------------------
// Category config
// ---------------------------------------------------------------------------

interface CategoryConfig {
  readonly label: string;
  readonly icon: React.ElementType;
}

const CATEGORY_CONFIG: Record<RecommendationCategory, CategoryConfig> = {
  process: { label: "Process", icon: Workflow },
  ownership: { label: "Ownership", icon: Users },
  risk_mitigation: { label: "Risk Mitigation", icon: Shield },
  communication: { label: "Communication", icon: MessageSquare },
  follow_up: { label: "Follow-up", icon: RotateCcw },
};

// ---------------------------------------------------------------------------
// Single recommendation card
// ---------------------------------------------------------------------------

interface SingleRecommendationProps {
  readonly recommendation: Recommendation;
  readonly index: number;
}

function SingleRecommendation({ recommendation, index }: SingleRecommendationProps) {
  const priorityStyle =
    EXTENDED_PRIORITY_STYLES[recommendation.priority] ??
    EXTENDED_PRIORITY_STYLES.medium;
  const priorityConfig = PRIORITY_CONFIG[recommendation.priority];
  const categoryConfig = CATEGORY_CONFIG[recommendation.category];
  const PriorityIcon = priorityConfig.icon;
  const CategoryIcon = categoryConfig.icon;

  return (
    <article
      className={cn(
        "group flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5",
        "shadow-sm transition-all duration-200 ease-out",
        "hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300"
      )}
      aria-label={`Recommendation ${index + 1}: ${recommendation.title}`}
    >
      {/* Header row: index + priority badge */}
      <div className="flex items-start justify-between gap-3">
        {/* Index chip */}
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
          aria-hidden="true"
        >
          {index + 1}
        </span>

        {/* Priority badge */}
        <Badge
          variant="outline"
          className={cn(
            "flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
            priorityStyle
          )}
        >
          <PriorityIcon className="h-3 w-3" aria-hidden="true" />
          {priorityConfig.label}
        </Badge>
      </div>

      {/* Title */}
      <h3 className="text-sm font-semibold text-slate-900 leading-snug">
        {recommendation.title}
      </h3>

      {/* Detail */}
      <p className="text-sm leading-relaxed text-slate-600 flex-1">
        {recommendation.detail}
      </p>

      {/* Footer: category + source count */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 mt-auto">
        {/* Category chip */}
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <CategoryIcon className="h-3 w-3" aria-hidden="true" />
          <span>{categoryConfig.label}</span>
        </div>

        {/* Source count */}
        {recommendation.sources.length > 0 && (
          <span className="text-xs text-slate-400">
            {recommendation.sources.length}{" "}
            {recommendation.sources.length === 1 ? "source" : "sources"}
          </span>
        )}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function RecommendationsSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-5 rounded" />
          <Skeleton className="h-5 w-40" />
        </div>
      </CardHeader>
      <CardContent className="px-6 pb-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col gap-3 rounded-xl border border-slate-100 p-5"
            >
              <div className="flex items-start justify-between">
                <Skeleton className="h-6 w-6 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-4 w-4/5" />
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-100">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-12" />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Error state
// ---------------------------------------------------------------------------

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="rounded-xl border border-red-100 bg-red-50/40 shadow-sm">
      <CardContent className="px-6 py-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
          <p className="text-sm font-medium text-red-700">
            Failed to load recommendations
          </p>
          <p className="text-xs text-red-500 max-w-sm">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardContent className="px-6 py-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
            <FileX className="h-5 w-5 text-slate-400" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-slate-500">
            No recommendations generated
          </p>
          <p className="text-xs text-slate-400 max-w-sm">
            No recommendations were generated for this meeting. This is normal
            for short or informational meetings.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * RecommendationCard
 *
 * Renders AI-generated smart recommendations in a responsive 2-column grid.
 * Each card shows priority badge, category, detail text, and source count.
 */
export default function RecommendationCard({
  recommendations,
  isLoading = false,
  errorMessage = null,
}: RecommendationCardProps) {
  if (isLoading) return <RecommendationsSkeleton />;
  if (errorMessage) return <ErrorState message={errorMessage} />;
  if (recommendations.length === 0) return <EmptyState />;

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-6">
        <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50"
            aria-hidden="true"
          >
            <Lightbulb className="h-4 w-4 text-amber-600" />
          </div>
          <div>
            Smart Recommendations
            <span className="ml-2 text-sm font-normal text-slate-400">
              ({recommendations.length})
            </span>
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent className="px-6 pb-6">
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          role="list"
          aria-label="Recommendations list"
        >
          {recommendations.map((rec, i) => (
            <div key={i} role="listitem">
              <SingleRecommendation recommendation={rec} index={i} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
