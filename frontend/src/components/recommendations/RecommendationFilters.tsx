/**
 * components/recommendations/RecommendationFilters.tsx
 * Filter bar: priority · category · sort. Pure presentation.
 */
import React from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { RecommendationFilterState, RecommendationSortKey } from "@/types/recommendations";
import type { Priority, RecommendationCategory } from "@/types/intelligence";

export interface RecommendationFiltersProps {
  readonly filters: RecommendationFilterState;
  readonly onFiltersChange: (patch: Partial<RecommendationFilterState>) => void;
  readonly totalVisible: number;
  readonly totalAll: number;
}

function countActive(f: RecommendationFilterState): number {
  let n = 0;
  if (f.priority !== "all") n++;
  if (f.category !== "all") n++;
  if (f.sort !== "priority") n++;
  return n;
}

function Chevron() {
  return (
    <svg className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

const selectCls = "h-8 rounded-lg border bg-white pl-2.5 pr-7 text-xs font-medium text-slate-700 shadow-sm appearance-none cursor-pointer focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors";

export default function RecommendationFilters({
  filters, onFiltersChange, totalVisible, totalAll,
}: RecommendationFiltersProps) {
  const active = countActive(filters);
  const reset = () => onFiltersChange({ priority: "all", category: "all", sort: "priority" });

  return (
    <div className="flex flex-wrap items-center gap-3" aria-label="Recommendation filters">
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Filters</span>
        {active > 0 && (
          <Badge variant="outline" className="h-4 min-w-[16px] rounded-full border-indigo-200 bg-indigo-50 px-1.5 text-[10px] font-semibold text-indigo-700">
            {active}
          </Badge>
        )}
      </div>

      {/* Priority */}
      <div className="relative">
        <label htmlFor="rec-priority" className="sr-only">Priority</label>
        <select id="rec-priority" value={filters.priority} onChange={(e) => onFiltersChange({ priority: e.target.value as Priority | "all" })}
          className={cn(selectCls, filters.priority !== "all" && "border-indigo-300 bg-indigo-50 text-indigo-700")}>
          <option value="all">All priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <Chevron />
      </div>

      {/* Category */}
      <div className="relative">
        <label htmlFor="rec-category" className="sr-only">Category</label>
        <select id="rec-category" value={filters.category} onChange={(e) => onFiltersChange({ category: e.target.value as RecommendationCategory | "all" })}
          className={cn(selectCls, filters.category !== "all" && "border-indigo-300 bg-indigo-50 text-indigo-700")}>
          <option value="all">All categories</option>
          <option value="process">Process</option>
          <option value="ownership">Ownership</option>
          <option value="risk_mitigation">Risk Mitigation</option>
          <option value="communication">Communication</option>
          <option value="follow_up">Follow-up</option>
        </select>
        <Chevron />
      </div>

      {/* Sort */}
      <div className="relative">
        <label htmlFor="rec-sort" className="sr-only">Sort</label>
        <select id="rec-sort" value={filters.sort} onChange={(e) => onFiltersChange({ sort: e.target.value as RecommendationSortKey })}
          className={cn(selectCls, filters.sort !== "priority" && "border-indigo-300 bg-indigo-50 text-indigo-700")}>
          <option value="priority">By priority</option>
          <option value="category">By category</option>
          <option value="alphabetical">A → Z</option>
        </select>
        <Chevron />
      </div>

      <span className="flex-1" />

      <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
        <span aria-live="polite"><strong className="font-semibold text-slate-700">{totalVisible}</strong> of {totalAll}</span>
        {active > 0 && (
          <button type="button" onClick={reset} aria-label="Reset filters"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
            <X className="h-3 w-3" />Reset
          </button>
        )}
      </div>
    </div>
  );
}
