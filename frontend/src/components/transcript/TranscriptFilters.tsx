/**
 * components/transcript/TranscriptFilters.tsx
 *
 * Filter bar for the transcript viewer.
 *
 * Controls:
 *   - Speaker dropdown  (All | per-speaker)
 *   - Sort toggle       (Oldest first | Newest first)
 *   - Active filter count badge
 *   - Reset all button
 *
 * Pure presentation — caller owns state via the useTranscript hook.
 */

import React from "react";
import { SlidersHorizontal, ArrowUpDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import SpeakerBadge from "./SpeakerBadge";
import {
  SPEAKER_COLORS,
  getSpeakerColorIndex,
  getSpeakerInitials,
} from "@/types/transcript";
import type { TranscriptFilterState } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptFiltersProps {
  readonly filters: TranscriptFilterState;
  readonly onFiltersChange: (patch: Partial<TranscriptFilterState>) => void;
  readonly speakerOptions: readonly string[];
  readonly totalVisible: number;
  readonly totalAll: number;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function activeFilterCount(filters: TranscriptFilterState): number {
  let n = 0;
  if (filters.speaker !== null) n++;
  if (filters.sort !== "asc") n++;
  return n;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TranscriptFilters({
  filters,
  onFiltersChange,
  speakerOptions,
  totalVisible,
  totalAll,
  className,
}: TranscriptFiltersProps) {
  const activeCount = activeFilterCount(filters);
  const isFiltered = totalVisible < totalAll;

  const handleReset = () => {
    onFiltersChange({ speaker: null, sort: "asc" });
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3",
        className
      )}
      aria-label="Transcript filters"
    >
      {/* Icon */}
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Filters</span>
        {activeCount > 0 && (
          <Badge
            variant="outline"
            className="h-4 min-w-[16px] rounded-full border-indigo-200 bg-indigo-50 px-1.5 text-[10px] font-semibold text-indigo-700"
          >
            {activeCount}
          </Badge>
        )}
      </div>

      {/* Speaker filter */}
      {speakerOptions.length > 1 && (
        <div className="relative">
          <label htmlFor="speaker-filter" className="sr-only">
            Filter by speaker
          </label>
          <select
            id="speaker-filter"
            value={filters.speaker ?? ""}
            onChange={(e) =>
              onFiltersChange({ speaker: e.target.value || null })
            }
            className={cn(
              "h-8 rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium",
              "text-slate-700 shadow-sm appearance-none cursor-pointer",
              "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
              "transition-colors duration-150",
              filters.speaker && "border-indigo-300 bg-indigo-50 text-indigo-700"
            )}
            aria-label="Filter by speaker"
          >
            <option value="">All speakers</option>
            {speakerOptions.map((spk) => (
              <option key={spk} value={spk}>
                {spk}
              </option>
            ))}
          </select>
          {/* Custom chevron */}
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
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
          </span>
        </div>
      )}

      {/* Sort toggle */}
      <button
        type="button"
        onClick={() =>
          onFiltersChange({ sort: filters.sort === "asc" ? "desc" : "asc" })
        }
        aria-label={
          filters.sort === "asc"
            ? "Sorted oldest first — click for newest first"
            : "Sorted newest first — click for oldest first"
        }
        title={
          filters.sort === "asc" ? "Oldest first" : "Newest first"
        }
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium",
          "transition-colors duration-150 shadow-sm",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
          filters.sort === "desc"
            ? "border-indigo-300 bg-indigo-50 text-indigo-700"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-800"
        )}
      >
        <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">
          {filters.sort === "asc" ? "Oldest first" : "Newest first"}
        </span>
      </button>

      {/* Active speaker pill */}
      {filters.speaker && (
        <div className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1">
          <SpeakerBadge
            label={filters.speaker}
            initials={getSpeakerInitials(filters.speaker)}
            colorIndex={getSpeakerColorIndex(filters.speaker)}
            size="sm"
            showName={true}
          />
          <button
            type="button"
            onClick={() => onFiltersChange({ speaker: null })}
            aria-label={`Remove speaker filter: ${filters.speaker}`}
            className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-indigo-400 hover:bg-indigo-100 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Spacer */}
      <span className="flex-1" />

      {/* Result count + reset */}
      <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
        <span aria-live="polite" aria-atomic="true">
          <strong className="font-semibold text-slate-700">{totalVisible}</strong>
          {" "}of {totalAll} segments
        </span>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset all filters"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
