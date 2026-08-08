/**
 * hooks/useTimeline.ts
 *
 * Central data hook for the Meeting Timeline module (Module 5).
 *
 * Responsibilities:
 *   - Fetch intelligence + metadata via getMeetingTimelineWithMeta
 *   - Enrich raw TimelineEvent objects with computed UI fields
 *   - Apply full-text search across description + speaker
 *   - Apply event type / speaker / sort filters
 *   - Manage search navigation (prev / next match)
 *   - Expose aggregate stats for the header
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMeetingTimelineWithMeta } from "@/services/timeline.service";
import { getEventImportance, TIMELINE_EVENT_CONFIG } from "@/types/timeline";
import { getSpeakerColorIndex, getSpeakerInitials } from "@/types/transcript";
import { formatTimestamp } from "@/types/intelligence";
import type {
  EnrichedTimelineEvent,
  TimelineFilterState,
  TimelineStats,
  UseTimelineReturn,
} from "@/types/timeline";
import type { TimelineEventType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Query key factory
// ---------------------------------------------------------------------------

export const timelineKeys = {
  all: ["timeline"] as const,
  byId: (id: number) => [...timelineKeys.all, id] as const,
} as const;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useTimeline(
  meetingId: number,
  enabled = true
): UseTimelineReturn {
  // ── Search ────────────────────────────────────────────────────────────────
  const [searchQuery, setSearchQueryRaw] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  const setSearchQuery = useCallback((q: string) => {
    setSearchQueryRaw(q);
    setActiveMatchIndex(0);
  }, []);

  // ── Filters ───────────────────────────────────────────────────────────────
  const [filters, setFiltersRaw] = useState<TimelineFilterState>({
    speaker: null,
    eventType: null,
    sort: "chronological",
  });

  const setFilters = useCallback((patch: Partial<TimelineFilterState>) => {
    setFiltersRaw((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── Data fetching ─────────────────────────────────────────────────────────
  const isEnabled = enabled && meetingId > 0;

  const query = useQuery({
    queryKey: timelineKeys.byId(meetingId),
    queryFn: () => getMeetingTimelineWithMeta(meetingId),
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 2000,
  });

  // ── Enrich events ─────────────────────────────────────────────────────────
  const events: readonly EnrichedTimelineEvent[] = useMemo(() => {
    const raw = query.data?.timeline?.events ?? [];
    // Always sort chronologically as base order
    const sorted = [...raw].sort((a, b) => a.timestamp - b.timestamp);
    return sorted.map((e, i): EnrichedTimelineEvent => {
      const speakerLabel = e.speaker?.trim() || "Unknown";
      return {
        ...e,
        index: i,
        speaker_label: speakerLabel,
        speaker_color_index: getSpeakerColorIndex(speakerLabel),
        speaker_initials: getSpeakerInitials(speakerLabel),
        formatted_time: formatTimestamp(e.timestamp),
        importance: getEventImportance(e.event_type),
      };
    });
  }, [query.data]);

  // ── Speaker options ───────────────────────────────────────────────────────
  const speakerOptions: readonly string[] = useMemo(() => {
    const seen = new Set<string>();
    for (const e of events) {
      if (e.speaker) seen.add(e.speaker);
    }
    return Array.from(seen).sort();
  }, [events]);

  // ── Type options ──────────────────────────────────────────────────────────
  const typeOptions: readonly TimelineEventType[] = useMemo(() => {
    const seen = new Set<TimelineEventType>();
    for (const e of events) seen.add(e.event_type);
    return (Object.keys(TIMELINE_EVENT_CONFIG) as TimelineEventType[]).filter(
      (t) => seen.has(t)
    );
  }, [events]);

  // ── Statistics ────────────────────────────────────────────────────────────
  const stats: TimelineStats = useMemo(() => {
    const byType: Partial<Record<TimelineEventType, number>> = {};
    const speakerDecisions = new Map<string, number>();
    const speakerCount = new Set<string>();

    for (const e of events) {
      byType[e.event_type] = (byType[e.event_type] ?? 0) + 1;
      if (e.speaker) speakerCount.add(e.speaker);
      if (e.event_type === "decision" && e.speaker) {
        speakerDecisions.set(
          e.speaker,
          (speakerDecisions.get(e.speaker) ?? 0) + 1
        );
      }
    }

    let mostActiveSpeaker: string | null = null;
    // Most active = appears most across all events
    const speakerEvents = new Map<string, number>();
    for (const e of events) {
      if (e.speaker)
        speakerEvents.set(e.speaker, (speakerEvents.get(e.speaker) ?? 0) + 1);
    }
    let maxEvents = 0;
    speakerEvents.forEach((count, speaker) => {
      if (count > maxEvents) {
        maxEvents = count;
        mostActiveSpeaker = speaker;
      }
    });

    let mostDecisions: string | null = null;
    let maxDecisions = 0;
    speakerDecisions.forEach((count, speaker) => {
      if (count > maxDecisions) {
        maxDecisions = count;
        mostDecisions = speaker;
      }
    });

    return {
      totalEvents: events.length,
      totalSpeakers: speakerCount.size,
      durationSeconds: query.data?.duration ?? null,
      mostActiveSpeaker,
      mostDecisions,
      byType,
    };
  }, [events, query.data]);

  // ── Filtered events ───────────────────────────────────────────────────────
  const filteredEvents: readonly EnrichedTimelineEvent[] = useMemo(() => {
    let result = events.slice();
    const q = searchQuery.trim().toLowerCase();

    // Search
    if (q) {
      result = result.filter(
        (e) =>
          e.description.toLowerCase().includes(q) ||
          (e.speaker ?? "").toLowerCase().includes(q)
      );
    }

    // Speaker filter
    if (filters.speaker) {
      result = result.filter((e) => e.speaker === filters.speaker);
    }

    // Event type filter
    if (filters.eventType) {
      result = result.filter((e) => e.event_type === filters.eventType);
    }

    // Sort (base order is always chronological from enrichment)
    if (filters.sort === "reverse") {
      result = result.slice().reverse();
    }

    return result;
  }, [events, searchQuery, filters]);

  // ── Search navigation ─────────────────────────────────────────────────────
  const matchingIndices: readonly number[] = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return filteredEvents.map((e) => e.index);
  }, [filteredEvents, searchQuery]);

  const matchCount = matchingIndices.length;

  const nextMatch = useCallback(() => {
    if (matchCount === 0) return;
    setActiveMatchIndex((i) => (i + 1) % matchCount);
  }, [matchCount]);

  const prevMatch = useCallback(() => {
    if (matchCount === 0) return;
    setActiveMatchIndex((i) => (i - 1 + matchCount) % matchCount);
  }, [matchCount]);

  return {
    events,
    filteredEvents,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    matchingIndices,
    activeMatchIndex,
    nextMatch,
    prevMatch,
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage: query.error?.message ?? null,
    refetch: () => void query.refetch(),
    speakerOptions,
    typeOptions,
    stats,
    meetingTitle: query.data?.title ?? `Meeting #${meetingId}`,
    meetingDuration: query.data?.duration ?? null,
  };
}
