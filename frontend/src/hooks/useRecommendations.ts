/**
 * hooks/useRecommendations.ts
 *
 * Central data hook for Module 8 — Recommendations Dashboard.
 *
 * Fetches full intelligence via getMeetingRecommendations, then derives:
 *   - Filtered/sorted recommendations
 *   - Risk list
 *   - Meeting score (computed from intelligence fields)
 *   - Follow-up items (from action_items + recommendations)
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMeetingRecommendations } from "@/services/recommendations.service";
import { computeMeetingScore } from "@/types/recommendations";
import type {
  RecommendationFilterState,
  RecommendationSortKey,
  FollowUpItem,
  UseRecommendationsReturn,
} from "@/types/recommendations";
import type { Priority, Recommendation, RecommendationCategory } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

export const recommendationKeys = {
  all: ["recommendations"] as const,
  byId: (id: number) => [...recommendationKeys.all, id] as const,
} as const;

// ---------------------------------------------------------------------------
// Priority sort order
// ---------------------------------------------------------------------------

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useRecommendations(
  meetingId: number,
  enabled = true
): UseRecommendationsReturn {
  const [filters, setFiltersRaw] = useState<RecommendationFilterState>({
    priority: "all",
    category: "all",
    sort: "priority",
  });

  const setFilters = useCallback(
    (patch: Partial<RecommendationFilterState>) =>
      setFiltersRaw((prev) => ({ ...prev, ...patch })),
    []
  );

  const query = useQuery({
    queryKey: recommendationKeys.byId(meetingId),
    queryFn: () => getMeetingRecommendations(meetingId),
    enabled: enabled && meetingId > 0,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 2000,
  });

  // ── Raw data ─────────────────────────────────────────────────────────────
  const intelligence = query.data?.intelligence;
  const recommendations = useMemo(
    () => intelligence?.recommendations?.recommendations ?? [],
    [intelligence]
  );
  const risks = useMemo(
    () => intelligence?.risks?.risks ?? [],
    [intelligence]
  );

  // ── Meeting score ─────────────────────────────────────────────────────────
  const meetingScore = useMemo(() => {
    if (!intelligence) return undefined;
    return computeMeetingScore(
      intelligence.insights?.meeting_effectiveness,
      intelligence.speaker_insights?.participation_balance,
      intelligence.decisions?.total ?? 0,
      intelligence.risks?.total ?? 0,
      intelligence.risks?.critical_count ?? 0,
      intelligence.action_items?.total ?? 0
    );
  }, [intelligence]);

  // ── Follow-up items ───────────────────────────────────────────────────────
  const followUps: readonly FollowUpItem[] = useMemo(() => {
    const items: FollowUpItem[] = [];

    // From action items
    for (const ai of intelligence?.action_items?.action_items ?? []) {
      items.push({
        id: `ai_${items.length}`,
        title: ai.task,
        description: null,
        owner: ai.owner,
        deadline: ai.deadline,
        priority: ai.priority,
        category: "action",
        source: "action_items",
      });
    }

    // Follow-up recommendations
    const followUpRecs = recommendations.filter(
      (r) => r.category === "follow_up"
    );
    for (const rec of followUpRecs) {
      items.push({
        id: `rec_${items.length}`,
        title: rec.title,
        description: rec.detail,
        owner: null,
        deadline: null,
        priority: rec.priority,
        category: "follow_up",
        source: "recommendations",
      });
    }

    return items.slice(0, 20); // cap at 20
  }, [intelligence, recommendations]);

  // ── Filtered + sorted recommendations ────────────────────────────────────
  const filteredRecommendations: readonly Recommendation[] = useMemo(() => {
    let result = recommendations.slice();

    if (filters.priority !== "all") {
      result = result.filter((r) => r.priority === filters.priority);
    }
    if (filters.category !== "all") {
      result = result.filter(
        (r) => r.category === (filters.category as RecommendationCategory)
      );
    }

    const sortFns: Record<RecommendationSortKey, (a: Recommendation, b: Recommendation) => number> = {
      priority:     (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
      category:     (a, b) => a.category.localeCompare(b.category),
      alphabetical: (a, b) => a.title.localeCompare(b.title),
    };
    result = result.slice().sort(sortFns[filters.sort]);

    return result;
  }, [recommendations, filters]);

  return {
    recommendations,
    filteredRecommendations,
    risks,
    meetingScore,
    followUps,
    filters,
    setFilters,
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage: query.error?.message ?? null,
    refetch: () => void query.refetch(),
    meetingTitle: query.data?.title ?? `Meeting #${meetingId}`,
    criticalRiskCount: intelligence?.risks?.critical_count ?? 0,
    totalRecommendations: recommendations.length,
  };
}
