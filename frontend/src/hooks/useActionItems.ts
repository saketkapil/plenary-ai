/**
 * hooks/useActionItems.ts
 *
 * Central data hook for the Action Center module.
 *
 * Responsibilities:
 *   - Fetch action items via React Query (GET /meetings/{id}/action-items)
 *   - Enrich raw items with computed fields (category, overdue, days_until_due)
 *   - Apply search query filtering
 *   - Apply status / priority / assignee / category filters
 *   - Apply sort order
 *   - Compute aggregate statistics
 *   - Expose stable callbacks and state setters
 *
 * Components never call services or transform data directly.
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getActionItems } from "@/services/action-items.service";
import {
  enrichActionItem,
  computeStats,
  applySearch,
  applyFilters,
  applySort,
} from "@/types/action-item";
import type {
  EnrichedActionItem,
  ActionFilterState,
  UseActionItemsReturn,
} from "@/types/action-item";

// ---------------------------------------------------------------------------
// Query key factory
// ---------------------------------------------------------------------------

export const actionItemKeys = {
  all: ["action-items"] as const,
  byMeeting: (meetingId: number) =>
    [...actionItemKeys.all, meetingId] as const,
} as const;

// ---------------------------------------------------------------------------
// Default filter state
// ---------------------------------------------------------------------------

const DEFAULT_FILTERS: ActionFilterState = {
  status: "all",
  priority: "all",
  assignee: "all",
  category: "all",
  sort: "newest",
  showOverdueOnly: false,
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * @param meetingId - Meeting to load action items for. Must be a positive integer.
 * @param enabled   - Set false to defer fetching (e.g. while meetingId resolves).
 */
export function useActionItems(
  meetingId: number,
  enabled = true
): UseActionItemsReturn {
  // ── Search ──────────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("");

  // ── Filters ─────────────────────────────────────────────────────────────
  const [filters, setFiltersRaw] = useState<ActionFilterState>(DEFAULT_FILTERS);

  const setFilters = useCallback((patch: Partial<ActionFilterState>) => {
    setFiltersRaw((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── Data fetching ────────────────────────────────────────────────────────
  const isEnabled = enabled && meetingId > 0;

  const query = useQuery({
    queryKey: actionItemKeys.byMeeting(meetingId),
    queryFn: () => getActionItems(meetingId),
    enabled: isEnabled,
    staleTime: 2 * 60 * 1000,  // 2 min — action items can be updated by others
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
    refetchOnWindowFocus: true,
  });

  // ── Enrich items ─────────────────────────────────────────────────────────
  const items: readonly EnrichedActionItem[] = useMemo(() => {
    const raw = query.data?.action_items ?? [];
    return raw.map((item, i) => enrichActionItem(item, i));
  }, [query.data]);

  // ── Statistics ────────────────────────────────────────────────────────────
  const stats = useMemo(
    () => (items.length > 0 || query.isSuccess ? computeStats(items) : undefined),
    [items, query.isSuccess]
  );

  // ── Assignee options ─────────────────────────────────────────────────────
  const assigneeOptions: readonly string[] = useMemo(() => {
    const seen = new Set<string>();
    for (const item of items) {
      seen.add(item.assignee_label);
    }
    return Array.from(seen).sort();
  }, [items]);

  // ── Category options ──────────────────────────────────────────────────────
  const categoryOptions: readonly string[] = useMemo(() => {
    const seen = new Set<string>();
    for (const item of items) {
      seen.add(item.category);
    }
    return Array.from(seen).sort();
  }, [items]);

  // ── Filtered + sorted items ───────────────────────────────────────────────
  const filteredItems: readonly EnrichedActionItem[] = useMemo(() => {
    const searched = applySearch(items, searchQuery);
    const filtered = applyFilters(searched, filters);
    return applySort(filtered, filters.sort);
  }, [items, searchQuery, filters]);

  // ── Refetch ───────────────────────────────────────────────────────────────
  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  // ── Error message ─────────────────────────────────────────────────────────
  const errorMessage = query.error?.message ?? null;

  return {
    items,
    filteredItems,
    stats,
    meetingId,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    assigneeOptions,
    categoryOptions,
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage,
    isFetching: query.isFetching,
    refetch,
  };
}
