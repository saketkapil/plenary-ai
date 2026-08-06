/**
 * hooks/useTranscript.ts
 *
 * Central data hook for the Transcript Viewer module.
 *
 * Responsibilities:
 *   - Fetch transcript segments + meeting metadata via React Query
 *   - Enrich raw segments with computed fields (word count, color, initials)
 *   - Apply search query → highlight ranges + filtered segments
 *   - Apply speaker / sort filters
 *   - Manage search navigation (prev / next match)
 *   - Expose stable refetch and setter callbacks
 *
 * Components never call services or transform data directly — they consume
 * only the typed values returned here.
 */

"use client";

import {
  useState,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { getTranscript, getMeetingMeta } from "@/services/transcript.service";
import {
  enrichSegment,
  buildSpeakerOrderMap,
  computeStats,
  findHighlightRanges,
} from "@/types/transcript";
import type {
  EnrichedSegment,
  TranscriptFilterState,
  UseTranscriptReturn,
  HighlightRange,
} from "@/types/transcript";

// ---------------------------------------------------------------------------
// Query key factories
// ---------------------------------------------------------------------------

export const transcriptKeys = {
  all: ["transcript"] as const,
  byId: (id: number) => [...transcriptKeys.all, id] as const,
  meta: (id: number) => ["meeting-meta-transcript", id] as const,
} as const;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * @param meetingId   - Meeting to load. Must be a positive integer.
 * @param enabled     - Set to false to defer fetching (e.g. while meetingId resolves).
 */
export function useTranscript(
  meetingId: number,
  enabled = true
): UseTranscriptReturn {
  // ── Search ───────────────────────────────────────────────────────────────
  const [searchQuery, setSearchQueryRaw] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  const setSearchQuery = useCallback((q: string) => {
    setSearchQueryRaw(q);
    setActiveMatchIndex(0); // reset navigation on new query
  }, []);

  // ── Filters ──────────────────────────────────────────────────────────────
  const [filters, setFiltersRaw] = useState<TranscriptFilterState>({
    speaker: null,
    sort: "asc",
  });

  const setFilters = useCallback((patch: Partial<TranscriptFilterState>) => {
    setFiltersRaw((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── Data fetching ─────────────────────────────────────────────────────────
  const isEnabled = enabled && meetingId > 0;

  const transcriptQuery = useQuery({
    queryKey: transcriptKeys.byId(meetingId),
    queryFn: () => getTranscript(meetingId),
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000, // 5 min — transcript text doesn't change
    retry: 1,
    retryDelay: 2000,
  });

  const metaQuery = useQuery({
    queryKey: transcriptKeys.meta(meetingId),
    queryFn: () => getMeetingMeta(meetingId),
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  // ── Enrich segments ───────────────────────────────────────────────────────
  const segments: readonly EnrichedSegment[] = useMemo(() => {
    const raw = transcriptQuery.data?.segments ?? [];
    const orderMap = buildSpeakerOrderMap(raw);
    return raw.map((seg, i) => enrichSegment(seg, i, orderMap));
  }, [transcriptQuery.data]);

  // ── Speaker options ───────────────────────────────────────────────────────
  const speakerOptions: readonly string[] = useMemo(() => {
    const seen = new Set<string>();
    for (const seg of segments) {
      seen.add(seg.speaker_label);
    }
    return Array.from(seen).sort();
  }, [segments]);

  // ── Statistics ────────────────────────────────────────────────────────────
  const stats = useMemo(
    () =>
      segments.length > 0
        ? computeStats(segments, metaQuery.data)
        : undefined,
    [segments, metaQuery.data]
  );

  // ── Search highlights ─────────────────────────────────────────────────────
  const highlights = useMemo<Readonly<Record<number, readonly HighlightRange[]>>>(() => {
    if (!searchQuery.trim()) return {};
    const result: Record<number, HighlightRange[]> = {};
    for (const seg of segments) {
      const ranges = findHighlightRanges(seg.text, searchQuery);
      if (ranges.length > 0) {
        result[seg.index] = ranges;
      }
    }
    return result;
  }, [segments, searchQuery]);

  // ── Matching segment indices (for navigation) ─────────────────────────────
  const matchingIndices: readonly number[] = useMemo(
    () => Object.keys(highlights).map(Number).sort((a, b) => a - b),
    [highlights]
  );

  const matchCount = matchingIndices.length;

  const nextMatch = useCallback(() => {
    if (matchCount === 0) return;
    setActiveMatchIndex((i) => (i + 1) % matchCount);
  }, [matchCount]);

  const prevMatch = useCallback(() => {
    if (matchCount === 0) return;
    setActiveMatchIndex((i) => (i - 1 + matchCount) % matchCount);
  }, [matchCount]);

  // ── Filtered + sorted segments ────────────────────────────────────────────
  const filteredSegments: readonly EnrichedSegment[] = useMemo(() => {
    let result = segments.slice();

    // Speaker filter
    if (filters.speaker) {
      result = result.filter((s) => s.speaker_label === filters.speaker);
    }

    // Search filter — only show segments that contain the query
    if (searchQuery.trim()) {
      result = result.filter((s) => s.index in highlights);
    }

    // Sort
    if (filters.sort === "desc") {
      result = result.slice().reverse();
    }

    return result;
  }, [segments, filters, searchQuery, highlights]);

  // ── Refetch ───────────────────────────────────────────────────────────────
  const refetch = useCallback(() => {
    void transcriptQuery.refetch();
    void metaQuery.refetch();
  }, [transcriptQuery, metaQuery]);

  // ── Error message ─────────────────────────────────────────────────────────
  const errorMessage =
    transcriptQuery.error?.message ?? metaQuery.error?.message ?? null;

  return {
    segments,
    filteredSegments,
    highlights,
    meta: metaQuery.data,
    stats,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    isLoading: transcriptQuery.isLoading || metaQuery.isLoading,
    isError: transcriptQuery.isError || metaQuery.isError,
    errorMessage,
    refetch,
    matchCount,
    activeMatchIndex,
    nextMatch,
    prevMatch,
    speakerOptions,
  };
}
