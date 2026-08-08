/**
 * components/timeline/TimelineHeader.tsx
 *
 * Page header for the Meeting Timeline:
 *   - Meeting name + icon
 *   - Duration badge
 *   - Total event count
 *   - Refresh button
 *   - TimelineLegend (desktop)
 *
 * Pure presentation.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarRange, RefreshCw, Clock } from "lucide-react";
import TimelineLegend from "./TimelineLegend";
import { formatDuration } from "@/types/intelligence";
import type { TimelineEventType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TimelineHeaderProps {
  readonly meetingTitle: string;
  readonly totalEvents: number;
  readonly durationSeconds: number | null;
  readonly activeTypes: readonly TimelineEventType[];
  readonly isLoading?: boolean;
  readonly isRefreshing?: boolean;
  readonly onRefresh: () => void;
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-8 w-8 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="h-9 w-24 rounded-lg" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TimelineHeader({
  meetingTitle,
  totalEvents,
  durationSeconds,
  activeTypes,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
}: TimelineHeaderProps) {
  if (isLoading) return <HeaderSkeleton />;

  return (
    <div className="flex flex-col gap-4">
      {/* Top row: title + refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100"
              aria-hidden="true"
            >
              <CalendarRange className="h-4 w-4 text-indigo-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 leading-tight truncate">
              Meeting Timeline
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-10">
            <Badge
              variant="outline"
              className="rounded-full border-slate-200 bg-slate-50 text-xs text-slate-500 max-w-[240px] truncate"
            >
              {meetingTitle}
            </Badge>

            <span className="text-xs text-slate-400">
              {totalEvents} event{totalEvents !== 1 ? "s" : ""}
            </span>

            {durationSeconds && (
              <div className="flex items-center gap-1 text-xs text-slate-400">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatDuration(durationSeconds)}
              </div>
            )}
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isRefreshing}
          className={cn(
            "shrink-0 self-start gap-2 border-slate-200 text-slate-600",
            "hover:bg-slate-50 hover:border-slate-300 hover:text-slate-800 transition-colors"
          )}
          aria-label={isRefreshing ? "Refreshing timeline" : "Refresh timeline"}
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
            aria-hidden="true"
          />
          {isRefreshing ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      {/* Legend row */}
      {activeTypes.length > 0 && (
        <TimelineLegend activeTypes={activeTypes} className="pl-0" />
      )}
    </div>
  );
}
