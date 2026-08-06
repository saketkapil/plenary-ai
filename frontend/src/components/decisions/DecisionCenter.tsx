/**
 * components/decisions/DecisionCenter.tsx
 *
 * Root container for Module 4 — Decision Center.
 *
 * Owns:
 *   - useDecisions hook (all data fetching + state)
 *   - Layout composition:
 *       1. Header (title, count, refresh)
 *       2. DecisionStatistics (overview cards)
 *       3. DecisionSearch
 *       4. DecisionFilters
 *       5. Decision list (DecisionCard × N)
 *       6. EmptyDecisionState
 *
 * Does NOT own:
 *   - Routing / QueryClientProvider (provided by page)
 *   - Global nav / sidebar
 *   - Authentication
 */

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { RefreshCw, Scale, Brain } from "lucide-react";
import { useDecisions } from "@/hooks/useDecisions";
import DecisionStatistics from "./DecisionStatistics";
import DecisionSearch from "./DecisionSearch";
import DecisionFilters from "./DecisionFilters";
import DecisionCard from "./DecisionCard";
import EmptyDecisionState from "./EmptyDecisionState";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecisionCenterProps {
  readonly meetingId: number;
}

// ---------------------------------------------------------------------------
// Loading skeleton (header)
// ---------------------------------------------------------------------------

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-8 w-8 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="h-9 w-24 rounded-lg" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card list skeleton
// ---------------------------------------------------------------------------

function CardListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-4 w-12" />
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <div className="flex items-center gap-2 pt-1">
            <Skeleton className="h-6 w-6 rounded-full" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function DecisionCenter({ meetingId }: DecisionCenterProps) {
  const {
    decisions,
    filteredDecisions,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    isLoading,
    isError,
    errorMessage,
    refetch,
    speakerOptions,
    typeOptions,
    stats,
    meetingTitle,
  } = useDecisions(meetingId);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    filters.speaker !== null ||
    filters.type !== null;

  // ── Error state ───────────────────────────────────────────────────────────
  if (isError) {
    return (
      <div className="w-full max-w-[1400px] mx-auto px-4 py-12 sm:px-6 lg:px-8">
        <EmptyDecisionState
          variant="error"
          errorMessage={errorMessage}
          onRetry={refetch}
        />
      </div>
    );
  }

  return (
    <main
      className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8"
      aria-label="Decision Center"
    >
      <div className="flex flex-col gap-8">

        {/* ── 1. Header ─────────────────────────────────────────────────── */}
        {isLoading ? (
          <HeaderSkeleton />
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100"
                  aria-hidden="true"
                >
                  <Scale className="h-4 w-4 text-amber-600" />
                </div>
                <h1 className="text-2xl font-bold text-slate-900 leading-tight truncate">
                  Decision Center
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-10">
                <Badge
                  variant="outline"
                  className="rounded-full border-slate-200 bg-slate-50 text-xs text-slate-500"
                >
                  <Brain className="mr-1 h-3 w-3" aria-hidden="true" />
                  {meetingTitle}
                </Badge>
                <span className="text-xs text-slate-400">
                  {stats.total} decision{stats.total !== 1 ? "s" : ""} recorded
                </span>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={refetch}
              className={cn(
                "shrink-0 self-start gap-2 border-slate-200 text-slate-600",
                "hover:bg-slate-50 hover:border-slate-300 hover:text-slate-800"
              )}
              aria-label="Refresh decision data"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        )}

        <Separator className="bg-slate-100" />

        {/* ── 2. Statistics ──────────────────────────────────────────────── */}
        <DecisionStatistics stats={stats} isLoading={isLoading} />

        {/* ── 3. Search ──────────────────────────────────────────────────── */}
        <DecisionSearch
          value={searchQuery}
          onChange={setSearchQuery}
          resultCount={filteredDecisions.length}
          totalCount={decisions.length}
        />

        {/* ── 4. Filters ─────────────────────────────────────────────────── */}
        {(!isLoading || decisions.length > 0) && (
          <DecisionFilters
            filters={filters}
            onFiltersChange={setFilters}
            speakerOptions={speakerOptions}
            typeOptions={typeOptions}
            totalVisible={filteredDecisions.length}
            totalAll={decisions.length}
          />
        )}

        {/* ── 5. Decision list ───────────────────────────────────────────── */}
        {isLoading ? (
          <CardListSkeleton />
        ) : filteredDecisions.length === 0 ? (
          <EmptyDecisionState
            variant={hasActiveFilter ? "no-match" : "empty"}
            onClear={() => {
              setSearchQuery("");
              setFilters({ speaker: null, type: null });
            }}
            onRetry={refetch}
          />
        ) : (
          <div
            className="space-y-3"
            role="list"
            aria-label="Decision cards"
          >
            {filteredDecisions.map((decision) => (
              <div key={decision.index} role="listitem">
                <DecisionCard decision={decision} />
              </div>
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
