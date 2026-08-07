/**
 * hooks/useGlobalSearch.ts
 *
 * Central data hook for Module 9 — Global AI Search.
 *
 * Strategy:
 *   1. Debounce input (300ms)
 *   2. Call GET /search?q= to get matching meetings (title/desc/transcript)
 *   3. Convert meeting results into UnifiedSearchResult items
 *   4. Apply client-side type filter + sort
 *   5. Group by type for display
 *
 * localStorage: persist recent searches (max 8).
 */

"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { searchMeetings } from "@/services/search.service";
import {
  RECENT_SEARCHES_KEY,
  MAX_RECENT_SEARCHES,
  TYPE_LABELS,
} from "@/types/search";
import type {
  UnifiedSearchResult,
  SearchGroup,
  SearchFilterState,
  SearchSortKey,
  SearchResultType,
  RecentSearch,
  UseGlobalSearchReturn,
} from "@/types/search";

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

const searchKeys = {
  byQuery: (q: string) => ["global-search", q] as const,
};

// ---------------------------------------------------------------------------
// Recent searches helpers
// ---------------------------------------------------------------------------

function loadRecent(): RecentSearch[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? "[]") as RecentSearch[];
  } catch { return []; }
}

function saveRecent(items: RecentSearch[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items));
  } catch { /* quota exceeded */ }
}

// ---------------------------------------------------------------------------
// Convert meeting search result to UnifiedSearchResult
// ---------------------------------------------------------------------------

function meetingToResult(
  mr: { id: number; title: string; description: string | null; status: string; created_at: string },
  query: string
): UnifiedSearchResult {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return {
    id: `meeting_${mr.id}`,
    type: "meeting",
    title: mr.title,
    preview: mr.description ?? mr.status,
    speaker: null,
    timestamp: null,
    formatted_time: null,
    meeting_id: mr.id,
    meeting_title: mr.title,
    created_at: mr.created_at,
    score: null,
    priority: null,
    matched_terms: terms.filter((t) =>
      [mr.title, mr.description ?? ""].join(" ").toLowerCase().includes(t)
    ),
  };
}

// ---------------------------------------------------------------------------
// Sort comparator
// ---------------------------------------------------------------------------

function sortResults(
  items: UnifiedSearchResult[],
  sort: SearchSortKey
): UnifiedSearchResult[] {
  switch (sort) {
    case "newest":
      return items.slice().sort((a, b) =>
        new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
      );
    case "oldest":
      return items.slice().sort((a, b) =>
        new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
      );
    case "alphabetical":
      return items.slice().sort((a, b) => a.title.localeCompare(b.title));
    case "relevance":
    default:
      // Keep original order (already relevance-ordered from backend)
      return items;
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useGlobalSearch(): UseGlobalSearchReturn {
  const [inputQuery, setInputQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [filters, setFiltersRaw] = useState<SearchFilterState>({
    types: [],
    sort: "relevance",
  });
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>(loadRecent);

  const setFilters = useCallback(
    (patch: Partial<SearchFilterState>) =>
      setFiltersRaw((prev) => ({ ...prev, ...patch })),
    []
  );

  // Debounce
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setQuery = useCallback((q: string) => {
    setInputQuery(q);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedQuery(q.trim()), 300);
  }, []);

  // Persist recent search when debounced query settles
  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecentSearches((prev) => {
      const filtered = prev.filter((r) => r.query !== q);
      const updated = [
        { query: q, timestamp: new Date().toISOString() },
        ...filtered,
      ].slice(0, MAX_RECENT_SEARCHES);
      saveRecent(updated);
      return updated;
    });
  }, [debouncedQuery]);

  // Search query — only fires when debounced query has ≥2 chars
  const isEnabled = debouncedQuery.length >= 2;

  const query = useQuery({
    queryKey: searchKeys.byQuery(debouncedQuery),
    queryFn: () => searchMeetings(debouncedQuery, 0, 50),
    enabled: isEnabled,
    staleTime: 60 * 1000,
    retry: 1,
  });

  // ── Convert + filter results ─────────────────────────────────────────────
  const allResults: readonly UnifiedSearchResult[] = useMemo(() => {
    if (!query.data) return [];
    const meetings = query.data.results.map((mr) =>
      meetingToResult(mr, debouncedQuery)
    );
    return meetings;
  }, [query.data, debouncedQuery]);

  const filteredResults: readonly UnifiedSearchResult[] = useMemo(() => {
    let result = allResults.slice() as UnifiedSearchResult[];

    // Type filter
    if (filters.types.length > 0) {
      result = result.filter((r) =>
        filters.types.includes(r.type as SearchResultType)
      );
    }

    return sortResults(result, filters.sort);
  }, [allResults, filters]);

  // ── Group by type ─────────────────────────────────────────────────────────
  const groups: readonly SearchGroup[] = useMemo(() => {
    const grouped = new Map<SearchResultType, UnifiedSearchResult[]>();
    for (const r of filteredResults) {
      const arr = grouped.get(r.type) ?? [];
      arr.push(r);
      grouped.set(r.type, arr);
    }
    return Array.from(grouped.entries()).map(([type, results]) => ({
      type,
      label: TYPE_LABELS[type],
      results,
      totalCount: results.length,
    }));
  }, [filteredResults]);

  // ── Recent searches management ────────────────────────────────────────────
  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    saveRecent([]);
  }, []);

  const removeRecentSearch = useCallback((q: string) => {
    setRecentSearches((prev) => {
      const updated = prev.filter((r) => r.query !== q);
      saveRecent(updated);
      return updated;
    });
  }, []);

  return {
    query: inputQuery,
    setQuery,
    results: filteredResults,
    groups,
    filters,
    setFilters,
    isLoading: query.isLoading && isEnabled,
    isError: query.isError,
    errorMessage: query.error?.message ?? null,
    totalCount: filteredResults.length,
    recentSearches,
    clearRecentSearches,
    removeRecentSearch,
  };
}
