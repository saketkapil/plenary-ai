/**
 * components/action-items/ActionCenter.tsx
 *
 * Root container for the Action Center module.
 *
 * Layout order (per spec):
 *   1. Page Header      — meeting title, task counts, refresh
 *   2. Statistics Cards — total, completed, pending, in-progress, priority, overdue
 *   3. Search Bar
 *   4. Filter Bar
 *   5. Action Item List
 *
 * Owns:
 *   - useActionItems hook (all data fetching + state)
 *   - Section composition
 *
 * Does NOT own:
 *   - Routing / QueryClientProvider (provided by page)
 *   - Auth
 *   - Global layout / navigation
 */

"use client";

import React from "react";
import {
  RefreshCw,
  CheckSquare,
  Clock,
  AlertTriangle,
  TrendingUp,
  Brain,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useActionItems } from "@/hooks/useActionItems";
import ActionStats from "./ActionStats";
import ActionSearch from "./ActionSearch";
import ActionFilters from "./ActionFilters";
import ActionItemCard from "./ActionItemCard";
import EmptyActionState from "./EmptyActionState";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionCenterProps {
  readonly meetingId: number;
}

// ---------------------------------------------------------------------------
// Page header
// ---------------------------------------------------------------------------

interface PageHeaderProps {
  readonly meetingId: number;
  readonly totalTasks: number;
  readonly pendingCount: number;
  readonly completedCount: number;
  readonly highPriorityCount: number;
  readonly isLoading: boolean;
  readonly isFetching: boolean;
  readonly onRefresh: () => void;
}

function PageHeader({
  meetingId,
  totalTasks,
  pendingCount,
  completedCount,
  highPriorityCount,
  isLoading,
  isFetching,
  onRefresh,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      {/* Left: icon + title + quick stats */}
      <div className="flex flex-col gap-2 min-w-0">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600"
            aria-hidden="true"
          >
            <CheckSquare className="h-4 w-4 text-white" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-64" />
          ) : (
            <h1 className="text-2xl font-bold text-slate-900 leading-tight truncate">
              Action Center
            </h1>
          )}
        </div>

        {/* Quick stat pills */}
        <div className="flex flex-wrap items-center gap-2 pl-10">
          {isLoading ? (
            <>
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </>
          ) : (
            <>
              <Badge
                variant="outline"
                className="gap-1.5 rounded-full border-slate-200 bg-slate-50 text-slate-600"
              >
                <Brain className="h-3 w-3" aria-hidden="true" />
                Meeting #{meetingId}
              </Badge>

              <Badge
                variant="outline"
                className="gap-1.5 rounded-full border-slate-200 bg-slate-50 text-slate-600"
              >
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                {totalTasks} Total
              </Badge>

              <Badge
                variant="outline"
                className="gap-1.5 rounded-full border-amber-200 bg-amber-50 text-amber-700"
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {pendingCount} Pending
              </Badge>

              <Badge
                variant="outline"
                className="gap-1.5 rounded-full border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                <CheckSquare className="h-3 w-3" aria-hidden="true" />
                {completedCount} Done
              </Badge>

              {highPriorityCount > 0 && (
                <Badge
                  variant="outline"
                  className="gap-1.5 rounded-full border-orange-200 bg-orange-50 text-orange-700"
                >
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {highPriorityCount} High Priority
                </Badge>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right: refresh button */}
      <Button
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isFetching || isLoading}
        className={cn(
          "shrink-0 gap-2 self-start border-slate-200 text-slate-600",
          "hover:bg-slate-50 hover:border-slate-300 hover:text-slate-800",
          "transition-colors"
        )}
        aria-label={isFetching ? "Refreshing action items" : "Refresh action items"}
      >
        <RefreshCw
          className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
          aria-hidden="true"
        />
        {isFetching ? "Refreshing…" : "Refresh"}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading skeleton list
// ---------------------------------------------------------------------------

function LoadingList() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading action items">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-14 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <div className="flex items-center gap-4">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Completion progress bar
// ---------------------------------------------------------------------------

function CompletionBar({ rate }: { rate: number }) {
  return (
    <div className="flex items-center gap-3" aria-label={`${rate}% completion rate`}>
      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-700"
          style={{ width: `${rate}%` }}
          aria-hidden="true"
        />
      </div>
      <span className="text-xs font-semibold text-slate-600 tabular-nums w-10 text-right">
        {rate}%
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main container
// ---------------------------------------------------------------------------

export default function ActionCenter({ meetingId }: ActionCenterProps) {
  const {
    items,
    filteredItems,
    stats,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    assigneeOptions,
    categoryOptions,
    isLoading,
    isError,
    errorMessage,
    isFetching,
    refetch,
  } = useActionItems(meetingId);

  // ── Error state ────────────────────────────────────────────────────────────
  if (isError) {
    return (
      <div className="w-full max-w-[1400px] mx-auto px-4 py-12 sm:px-6 lg:px-8">
        <EmptyActionState
          variant="error"
          errorMessage={errorMessage}
          onRetry={refetch}
        />
      </div>
    );
  }

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    filters.status !== "all" ||
    filters.priority !== "all" ||
    filters.assignee !== "all" ||
    filters.category !== "all" ||
    filters.showOverdueOnly;

  const handleClearAll = () => {
    setSearchQuery("");
    setFilters({
      status: "all",
      priority: "all",
      assignee: "all",
      category: "all",
      sort: "newest",
      showOverdueOnly: false,
    });
  };

  return (
    <main
      className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8"
      aria-label="Action Center"
    >
      <div className="flex flex-col gap-6">

        {/* 1. Page Header */}
        <PageHeader
          meetingId={meetingId}
          totalTasks={stats?.total ?? 0}
          pendingCount={stats?.open ?? 0}
          completedCount={stats?.done ?? 0}
          highPriorityCount={stats?.high_priority ?? 0}
          isLoading={isLoading}
          isFetching={isFetching}
          onRefresh={refetch}
        />

        <Separator className="bg-slate-100" />

        {/* 2. Statistics Cards */}
        <ActionStats stats={stats} isLoading={isLoading} />

        {/* Completion progress bar */}
        {!isLoading && stats && stats.total > 0 && (
          <CompletionBar rate={stats.completion_rate} />
        )}

        {/* 3. Search */}
        <ActionSearch
          value={searchQuery}
          onChange={setSearchQuery}
          resultCount={filteredItems.length}
          totalCount={items.length}
        />

        {/* 4. Filters */}
        {(!isLoading) && (
          <ActionFilters
            filters={filters}
            onFiltersChange={setFilters}
            assigneeOptions={assigneeOptions}
            categoryOptions={categoryOptions}
            totalVisible={filteredItems.length}
            totalAll={items.length}
          />
        )}

        {/* 5. Action Item List */}
        {isLoading ? (
          <LoadingList />
        ) : filteredItems.length === 0 ? (
          <EmptyActionState
            variant={
              items.length === 0 ? "empty" : "no-match"
            }
            onRetry={items.length === 0 ? refetch : undefined}
            onClear={hasActiveFilter ? handleClearAll : undefined}
          />
        ) : (
          <section
            aria-label={`${filteredItems.length} action items`}
            className="flex flex-col gap-3"
          >
            {filteredItems.map((item) => (
              <ActionItemCard key={item.id} item={item} />
            ))}

            {/* Footer summary */}
            {filteredItems.length > 0 && (
              <p className="text-center text-xs text-slate-400 pt-2">
                Showing {filteredItems.length} of {items.length} action items
              </p>
            )}
          </section>
        )}

      </div>
    </main>
  );
}
