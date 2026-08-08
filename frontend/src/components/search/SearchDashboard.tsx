/**
 * components/search/SearchDashboard.tsx
 * Root container for Module 9 — Global AI Search.
 */
"use client";

import React, { useMemo } from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Search } from "lucide-react";
import { useGlobalSearch } from "@/hooks/useGlobalSearch";
import SearchBar from "./SearchBar";
import SearchFilters from "./SearchFilters";
import SearchGroup from "./SearchGroup";
import RecentSearches from "./RecentSearches";
import EmptySearch from "./EmptySearch";
import type { SearchResultType } from "@/types/search";

function ResultsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading results">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <Skeleton className="h-8 w-8 rounded-lg shrink-0 mt-0.5" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
            <div className="flex gap-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SearchDashboard() {
  const {
    query, setQuery, results, groups, filters, setFilters,
    isLoading, isError, errorMessage, totalCount,
    recentSearches, clearRecentSearches, removeRecentSearch,
  } = useGlobalSearch();

  const hasQuery = query.trim().length >= 2;

  const availableTypes: readonly SearchResultType[] = useMemo(
    () => [...new Set(results.map((r) => r.type))],
    [results]
  );

  return (
    <main className="w-full max-w-[900px] mx-auto px-4 py-8 sm:px-6 lg:px-8" aria-label="Global Search">
      <div className="flex flex-col gap-8">

        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg" aria-hidden="true">
            <Search className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Search</h1>
            <p className="mt-0.5 text-sm text-slate-500">Find anything across all your meetings</p>
          </div>
        </div>

        <SearchBar value={query} onChange={setQuery} isLoading={isLoading} autoFocus className="w-full" />

        {!hasQuery && recentSearches.length > 0 && (
          <RecentSearches searches={recentSearches} onSelect={setQuery} onRemove={removeRecentSearch} onClear={clearRecentSearches} />
        )}

        {isLoading ? (
          <ResultsSkeleton />
        ) : isError ? (
          <EmptySearch variant="error" errorMessage={errorMessage} onRetry={() => setQuery(query)} />
        ) : !hasQuery ? (
          <EmptySearch variant="idle" onExampleClick={setQuery} />
        ) : results.length === 0 ? (
          <EmptySearch variant="no-results" query={query} />
        ) : (
          <div className={cn("flex flex-col gap-6")}>
            <SearchFilters filters={filters} onFiltersChange={setFilters} availableTypes={availableTypes} totalResults={totalCount} />
            <div className="flex flex-col gap-5">
              {groups.map((group) => (
                <SearchGroup key={group.type} group={group} query={query} defaultOpen />
              ))}
            </div>
          </div>
        )}

      </div>
    </main>
  );
}
