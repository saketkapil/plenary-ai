/**
 * components/search/SearchFilters.tsx
 * Type chips + sort dropdown for search results. Pure presentation.
 */
import React from "react";
import { cn } from "@/lib/utils";
import { SlidersHorizontal, X } from "lucide-react";
import { TYPE_LABELS } from "@/types/search";
import type { SearchFilterState, SearchResultType, SearchSortKey } from "@/types/search";

export interface SearchFiltersProps {
  readonly filters: SearchFilterState;
  readonly onFiltersChange: (patch: Partial<SearchFilterState>) => void;
  readonly availableTypes: readonly SearchResultType[];
  readonly totalResults: number;
}

const SORT_OPTIONS: { value: SearchSortKey; label: string }[] = [
  { value: "relevance",   label: "Relevance" },
  { value: "newest",      label: "Newest" },
  { value: "oldest",      label: "Oldest" },
  { value: "alphabetical",label: "A → Z" },
];

function Chevron() {
  return (
    <svg className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export default function SearchFilters({
  filters, onFiltersChange, availableTypes, totalResults,
}: SearchFiltersProps) {
  const toggleType = (type: SearchResultType) => {
    const cur = filters.types;
    const updated = cur.includes(type) ? cur.filter((t) => t !== type) : [...cur, type];
    onFiltersChange({ types: updated });
  };

  const hasActiveFilters = filters.types.length > 0 || filters.sort !== "relevance";

  return (
    <div className="flex flex-wrap items-center gap-3" aria-label="Search filters">
      <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />

      {/* Type chips */}
      {availableTypes.map((type) => (
        <button key={type} type="button" onClick={() => toggleType(type)}
          aria-pressed={filters.types.includes(type)}
          className={cn(
            "rounded-full border px-2.5 py-1 text-xs font-medium transition-all",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
            filters.types.includes(type)
              ? "border-indigo-300 bg-indigo-600 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          )}>
          {TYPE_LABELS[type]}
        </button>
      ))}

      {/* Sort */}
      <div className="relative ml-auto">
        <label htmlFor="search-sort" className="sr-only">Sort results</label>
        <select id="search-sort" value={filters.sort}
          onChange={(e) => onFiltersChange({ sort: e.target.value as SearchSortKey })}
          className={cn(
            "h-8 rounded-lg border bg-white pl-2.5 pr-7 text-xs font-medium text-slate-700 shadow-sm appearance-none cursor-pointer",
            "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors",
            filters.sort !== "relevance" && "border-indigo-300 bg-indigo-50 text-indigo-700"
          )}>
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <Chevron />
      </div>

      {/* Result count + reset */}
      <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
        <span aria-live="polite"><strong className="font-semibold text-slate-700">{totalResults}</strong> result{totalResults !== 1 ? "s" : ""}</span>
        {hasActiveFilters && (
          <button type="button" onClick={() => onFiltersChange({ types: [], sort: "relevance" })} aria-label="Reset filters"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
            <X className="h-3 w-3" />Reset
          </button>
        )}
      </div>
    </div>
  );
}
