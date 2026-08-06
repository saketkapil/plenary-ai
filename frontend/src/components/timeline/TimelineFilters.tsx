/**
 * components/timeline/TimelineFilters.tsx
 *
 * Filter + sort bar for the Meeting Timeline.
 * Controls: Speaker · Event Type · Sort (chronological/reverse) · Reset
 *
 * Pure presentation — caller owns state.
 */

import React from "react";
import { SlidersHorizontal, X, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { TIMELINE_EVENT_CONFIG } from "@/types/timeline";
import type { TimelineFilterState, TimelineSortKey } from "@/types/timeline";
import type { TimelineEventType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TimelineFiltersProps {
  readonly filters: TimelineFilterState;
  readonly onFiltersChange: (patch: Partial<TimelineFilterState>) => void;
  readonly speakerOptions: readonly string[];
  readonly typeOptions: readonly TimelineEventType[];
  readonly totalVisible: number;
  readonly totalAll: number;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function activeCount(filters: TimelineFilterState): number {
  let n = 0;
  if (filters.speaker !== null) n++;
  if (filters.eventType !== null) n++;
  if (filters.sort !== "chronological") n++;
  return n;
}

const SORT_OPTIONS: { value: TimelineSortKey; label: string }[] = [
  { value: "chronological", label: "Chronological" },
  { value: "reverse", label: "Reverse order" },
];

// Shared chevron svg
function Chevron() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path
        d="M2 3.5L5 6.5L8 3.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TimelineFilters({
  filters,
  onFiltersChange,
  speakerOptions,
  typeOptions,
  totalVisible,
  totalAll,
  className,
}: TimelineFiltersProps) {
  const count = activeCount(filters);

  const handleReset = () =>
    onFiltersChange({ speaker: null, eventType: null, sort: "chronological" });

  return (
    <div
      className={cn("flex flex-wrap items-center gap-3", className)}
      aria-label="Timeline filters"
    >
      {/* Label */}
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Filters</span>
        {count > 0 && (
          <Badge
            variant="outline"
            className="h-4 min-w-[16px] rounded-full border-indigo-200 bg-indigo-50 px-1.5 text-[10px] font-semibold text-indigo-700"
          >
            {count}
          </Badge>
        )}
      </div>

      {/* Speaker filter */}
      {speakerOptions.length > 0 && (
        <div className="relative">
          <label htmlFor="timeline-speaker-filter" className="sr-only">
            Filter by speaker
          </label>
          <select
            id="timeline-speaker-filter"
            value={filters.speaker ?? ""}
            onChange={(e) =>
              onFiltersChange({ speaker: e.target.value || null })
            }
            className={cn(
              "h-8 rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium",
              "text-slate-700 shadow-sm appearance-none cursor-pointer",
              "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors",
              filters.speaker && "border-indigo-300 bg-indigo-50 text-indigo-700"
            )}
          >
            <option value="">All speakers</option>
            {speakerOptions.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
            <Chevron />
          </span>
        </div>
      )}

      {/* Event type filter */}
      {typeOptions.length > 1 && (
        <div className="relative">
          <label htmlFor="timeline-type-filter" className="sr-only">
            Filter by event type
          </label>
          <select
            id="timeline-type-filter"
            value={filters.eventType ?? ""}
            onChange={(e) =>
              onFiltersChange({
                eventType: (e.target.value as TimelineEventType) || null,
              })
            }
            className={cn(
              "h-8 rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium",
              "text-slate-700 shadow-sm appearance-none cursor-pointer",
              "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors",
              filters.eventType && "border-indigo-300 bg-indigo-50 text-indigo-700"
            )}
          >
            <option value="">All types</option>
            {typeOptions.map((t) => (
              <option key={t} value={t}>
                {TIMELINE_EVENT_CONFIG[t].label}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
            <Chevron />
          </span>
        </div>
      )}

      {/* Sort */}
      <div className="relative flex items-center">
        <ArrowUpDown
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
          aria-hidden="true"
        />
        <label htmlFor="timeline-sort" className="sr-only">Sort order</label>
        <select
          id="timeline-sort"
          value={filters.sort}
          onChange={(e) =>
            onFiltersChange({ sort: e.target.value as TimelineSortKey })
          }
          className={cn(
            "h-8 rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-xs font-medium",
            "text-slate-700 shadow-sm appearance-none cursor-pointer",
            "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors",
            filters.sort !== "chronological" && "border-indigo-300 bg-indigo-50 text-indigo-700"
          )}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
          <Chevron />
        </span>
      </div>

      {/* Spacer */}
      <span className="flex-1" />

      {/* Count + reset */}
      <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
        <span aria-live="polite" aria-atomic="true">
          <strong className="font-semibold text-slate-700">{totalVisible}</strong>
          {" "}of {totalAll} events
        </span>
        {count > 0 && (
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset all filters"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
