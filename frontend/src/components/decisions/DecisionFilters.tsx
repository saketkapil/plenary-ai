/**
 * components/decisions/DecisionFilters.tsx
 *
 * Filter + sort bar for the Decision Center.
 *
 * Controls:
 *   - Speaker filter (select)
 *   - Decision type filter (select)
 *   - Sort toggle (newest/oldest/type/participants)
 *   - Active filter count badge
 *   - Reset all
 *
 * Pure presentation — caller owns state.
 */

import React from "react";
import { SlidersHorizontal, X, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { DECISION_TYPE_CONFIG } from "@/types/decision";
import type { DecisionFilterState, DecisionSortKey } from "@/types/decision";
import type { DecisionType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecisionFiltersProps {
  readonly filters: DecisionFilterState;
  readonly onFiltersChange: (patch: Partial<DecisionFilterState>) => void;
  readonly speakerOptions: readonly string[];
  readonly typeOptions: readonly DecisionType[];
  readonly totalVisible: number;
  readonly totalAll: number;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function activeCount(filters: DecisionFilterState): number {
  let n = 0;
  if (filters.speaker !== null) n++;
  if (filters.type !== null) n++;
  if (filters.sort !== "newest") n++;
  return n;
}

const SORT_OPTIONS: { value: DecisionSortKey; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "type", label: "By type" },
  { value: "participants", label: "By speaker" },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function DecisionFilters({
  filters,
  onFiltersChange,
  speakerOptions,
  typeOptions,
  totalVisible,
  totalAll,
  className,
}: DecisionFiltersProps) {
  const count = activeCount(filters);

  const handleReset = () =>
    onFiltersChange({ speaker: null, type: null, sort: "newest" });

  return (
    <div
      className={cn("flex flex-wrap items-center gap-3", className)}
      aria-label="Decision filters"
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
          <label htmlFor="decision-speaker-filter" className="sr-only">
            Filter by speaker
          </label>
          <select
            id="decision-speaker-filter"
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
          >
            <option value="">All speakers</option>
            {speakerOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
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

      {/* Type filter */}
      {typeOptions.length > 1 && (
        <div className="relative">
          <label htmlFor="decision-type-filter" className="sr-only">
            Filter by type
          </label>
          <select
            id="decision-type-filter"
            value={filters.type ?? ""}
            onChange={(e) =>
              onFiltersChange({
                type: (e.target.value as DecisionType) || null,
              })
            }
            className={cn(
              "h-8 rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium",
              "text-slate-700 shadow-sm appearance-none cursor-pointer",
              "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
              "transition-colors duration-150",
              filters.type && "border-indigo-300 bg-indigo-50 text-indigo-700"
            )}
          >
            <option value="">All types</option>
            {typeOptions.map((t) => (
              <option key={t} value={t}>
                {DECISION_TYPE_CONFIG[t].label}
              </option>
            ))}
          </select>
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

      {/* Sort */}
      <div className="relative">
        <label htmlFor="decision-sort" className="sr-only">
          Sort decisions
        </label>
        <div className="flex items-center">
          <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <select
            id="decision-sort"
            value={filters.sort}
            onChange={(e) =>
              onFiltersChange({ sort: e.target.value as DecisionSortKey })
            }
            className={cn(
              "h-8 rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-xs font-medium",
              "text-slate-700 shadow-sm appearance-none cursor-pointer",
              "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
              "transition-colors duration-150",
              filters.sort !== "newest" && "border-indigo-300 bg-indigo-50 text-indigo-700"
            )}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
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
      </div>

      {/* Spacer */}
      <span className="flex-1" />

      {/* Result count + reset */}
      <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
        <span aria-live="polite" aria-atomic="true">
          <strong className="font-semibold text-slate-700">{totalVisible}</strong>
          {" "}of {totalAll} decisions
        </span>
        {count > 0 && (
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
