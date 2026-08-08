/**
 * components/search/SearchGroup.tsx
 * Collapsible group of search results by type.
 */
"use client";

import React, { useState, memo } from "react";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import SearchResult from "./SearchResult";
import type { SearchGroup as SearchGroupType } from "@/types/search";

export interface SearchGroupProps {
  readonly group: SearchGroupType;
  readonly query: string;
  readonly defaultOpen?: boolean;
}

const MAX_VISIBLE = 5;

function SearchGroupInner({ group, query, defaultOpen = true }: SearchGroupProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [showAll, setShowAll] = useState(false);

  const visible = showAll ? group.results : group.results.slice(0, MAX_VISIBLE);
  const hasMore = group.results.length > MAX_VISIBLE && !showAll;

  return (
    <section aria-label={group.label}>
      {/* Group header */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          "flex w-full items-center gap-2 px-1 py-2 text-left",
          "hover:bg-slate-50 rounded-lg transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        )}
      >
        {open
          ? <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
          : <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
        }
        <span className="text-sm font-semibold text-slate-700">{group.label}</span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
          {group.totalCount}
        </span>
      </button>

      {/* Results */}
      {open && (
        <div className="mt-2 space-y-2" role="list" aria-label={`${group.label} results`}>
          {visible.map((result) => (
            <div key={result.id} role="listitem">
              <SearchResult result={result} query={query} />
            </div>
          ))}

          {hasMore && (
            <button type="button" onClick={() => setShowAll(true)}
              className="w-full rounded-xl border border-dashed border-slate-200 py-2.5 text-xs font-medium text-slate-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
              Show {group.results.length - MAX_VISIBLE} more {group.label.toLowerCase()}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

const SearchGroup = memo(SearchGroupInner);
SearchGroup.displayName = "SearchGroup";
export default SearchGroup;
