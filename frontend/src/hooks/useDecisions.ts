/**
 * hooks/useDecisions.ts
 *
 * Central data hook for the Decision Center module (Module 4).
 *
 * Responsibilities:
 *   - Fetch intelligence + metadata via getMeetingDecisionsWithMeta
 *   - Enrich raw Decision objects with computed UI fields
 *   - Apply search query (description + participants)
 *   - Apply speaker / type / sort filters
 *   - Expose stable setters and aggregate stats
 *
 * Components never call services directly — they consume only the typed
 * values returned here.
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMeetingDecisionsWithMeta } from "@/services/decisions.service";
import {
  deriveTitle,
  getImportanceFromType,
  DECISION_TYPE_CONFIG,
} from "@/types/decision";
import { getSpeakerColorIndex, getSpeakerInitials } from "@/types/transcript";
import type {
  EnrichedDecision,
  DecisionFilterState,
  DecisionSortKey,
  DecisionStats,
  UseDecisionsReturn,
} from "@/types/decision";
import type { DecisionType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Query key factory
// ---------------------------------------------------------------------------

export const decisionKeys = {
  all: ["decisions"] as const,
  byId: (id: number) => [...decisionKeys.all, id] as const,
} as const;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useDecisions(
  meetingId: number,
  enabled = true
): UseDecisionsReturn {
  // ── Search ────────────────────────────────────────────────────────────────
  const [searchQuery, setSearchQueryRaw] = useState("");

  const setSearchQuery = useCallback((q: string) => {
    setSearchQueryRaw(q);
  }, []);

  // ── Filters ───────────────────────────────────────────────────────────────
  const [filters, setFiltersRaw] = useState<DecisionFilterState>({
    speaker: null,
    type: null,
    sort: "newest",
  });

  const setFilters = useCallback((patch: Partial<DecisionFilterState>) => {
    setFiltersRaw((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── Data fetching ─────────────────────────────────────────────────────────
  const isEnabled = enabled && meetingId > 0;

  const query = useQuery({
    queryKey: decisionKeys.byId(meetingId),
    queryFn: () => getMeetingDecisionsWithMeta(meetingId),
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 2000,
  });

  // ── Enrich decisions ──────────────────────────────────────────────────────
  const decisions: readonly EnrichedDecision[] = useMemo(() => {
    const raw = query.data?.decisions?.decisions ?? [];
    return raw.map((d, i): EnrichedDecision => {
      const primarySpeaker =
        d.participants.length > 0 ? d.participants[0] : "Unknown";
      const timestampSeconds = d.source?.start_time ?? null;
      return {
        ...d,
        index: i,
        title: deriveTitle(d.description),
        primary_speaker: primarySpeaker,
        speaker_color_index: getSpeakerColorIndex(primarySpeaker),
        speaker_initials: getSpeakerInitials(primarySpeaker),
        timestamp_seconds: timestampSeconds,
        importance: getImportanceFromType(d.decision_type),
      };
    });
  }, [query.data]);

  // ── Speaker options ───────────────────────────────────────────────────────
  const speakerOptions: readonly string[] = useMemo(() => {
    const seen = new Set<string>();
    for (const d of decisions) {
      for (const p of d.participants) {
        if (p) seen.add(p);
      }
    }
    return Array.from(seen).sort();
  }, [decisions]);

  // ── Type options ──────────────────────────────────────────────────────────
  const typeOptions: readonly DecisionType[] = useMemo(() => {
    const seen = new Set<DecisionType>();
    for (const d of decisions) seen.add(d.decision_type);
    // Preserve canonical order from config
    return (Object.keys(DECISION_TYPE_CONFIG) as DecisionType[]).filter((t) =>
      seen.has(t)
    );
  }, [decisions]);

  // ── Statistics ────────────────────────────────────────────────────────────
  const stats: DecisionStats = useMemo(() => {
    const byType = {} as Record<DecisionType, number>;
    const speakerCount = new Map<string, number>();

    for (const d of decisions) {
      byType[d.decision_type] = (byType[d.decision_type] ?? 0) + 1;
      for (const p of d.participants) {
        if (p) speakerCount.set(p, (speakerCount.get(p) ?? 0) + 1);
      }
    }

    let mostActive: string | null = null;
    let maxCount = 0;
    speakerCount.forEach((count, speaker) => {
      if (count > maxCount) {
        maxCount = count;
        mostActive = speaker;
      }
    });

    return {
      total: decisions.length,
      byType,
      uniqueSpeakers: speakerCount.size,
      mostActive,
    };
  }, [decisions]);

  // ── Filtered + sorted decisions ───────────────────────────────────────────
  const filteredDecisions: readonly EnrichedDecision[] = useMemo(() => {
    let result = decisions.slice();
    const q = searchQuery.trim().toLowerCase();

    // Search: description + participants
    if (q) {
      result = result.filter(
        (d) =>
          d.description.toLowerCase().includes(q) ||
          d.participants.some((p) => p.toLowerCase().includes(q)) ||
          d.title.toLowerCase().includes(q)
      );
    }

    // Speaker filter
    if (filters.speaker) {
      result = result.filter((d) =>
        d.participants.includes(filters.speaker!)
      );
    }

    // Type filter
    if (filters.type) {
      result = result.filter((d) => d.decision_type === filters.type);
    }

    // Sort
    const sortFns: Record<DecisionSortKey, (a: EnrichedDecision, b: EnrichedDecision) => number> = {
      newest: (a, b) =>
        (b.timestamp_seconds ?? 0) - (a.timestamp_seconds ?? 0),
      oldest: (a, b) =>
        (a.timestamp_seconds ?? 0) - (b.timestamp_seconds ?? 0),
      type: (a, b) =>
        a.decision_type.localeCompare(b.decision_type),
      participants: (a, b) =>
        a.primary_speaker.localeCompare(b.primary_speaker),
    };

    result = result.slice().sort(sortFns[filters.sort]);

    return result;
  }, [decisions, searchQuery, filters]);

  // ── Error message ─────────────────────────────────────────────────────────
  const errorMessage = query.error?.message ?? null;

  return {
    decisions,
    filteredDecisions,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage,
    refetch: () => void query.refetch(),
    speakerOptions,
    typeOptions,
    stats,
    meetingTitle: query.data?.title ?? `Meeting #${meetingId}`,
    meetingDuration: query.data?.duration ?? null,
  };
}
