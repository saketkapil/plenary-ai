/**
 * components/search/RecentSearches.tsx
 * Recent search history chips. Pure presentation.
 */
import React from "react";
import { cn } from "@/lib/utils";
import { History, X, Trash2 } from "lucide-react";
import type { RecentSearch } from "@/types/search";

export interface RecentSearchesProps {
  readonly searches: readonly RecentSearch[];
  readonly onSelect: (q: string) => void;
  readonly onRemove: (q: string) => void;
  readonly onClear: () => void;
}

export default function RecentSearches({
  searches, onSelect, onRemove, onClear,
}: RecentSearchesProps) {
  if (searches.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400 uppercase tracking-wide">
          <History className="h-3 w-3" aria-hidden="true" />
          Recent searches
        </span>
        <button type="button" onClick={onClear} aria-label="Clear recent searches"
          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
          <Trash2 className="h-3 w-3" />Clear
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {searches.map((s) => (
          <div key={s.query} className="group flex items-center gap-1 rounded-full border border-slate-200 bg-white shadow-sm hover:border-indigo-300 hover:bg-indigo-50 transition-colors">
            <button type="button" onClick={() => onSelect(s.query)}
              className="flex items-center gap-1.5 pl-3 pr-1 py-1.5 text-xs text-slate-600 group-hover:text-indigo-700 focus-visible:outline-none">
              <History className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-indigo-400" aria-hidden="true" />
              {s.query}
            </button>
            <button type="button" onClick={() => onRemove(s.query)} aria-label={`Remove "${s.query}"`}
              className={cn(
                "mr-1 flex h-4 w-4 items-center justify-center rounded-full text-slate-300",
                "hover:bg-slate-200 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400"
              )}>
              <X className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
