/**
 * hooks/useSpeakerInsights.ts
 *
 * Central data hook for the Speaker Insights module (Module 6).
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMeetingSpeakerInsights } from "@/services/speaker-insights.service";
import {
  getSpeakerInitials,
  getSpeakerColorIndex,
  formatTalkTime,
} from "@/types/speaker-insights";
import type {
  EnrichedSpeaker,
  SpeakerSortKey,
  SpeakerOverallStats,
  UseSpeakerInsightsReturn,
} from "@/types/speaker-insights";

export const speakerInsightKeys = {
  all: ["speaker-insights"] as const,
  byId: (id: number) => [...speakerInsightKeys.all, id] as const,
} as const;

export function useSpeakerInsights(
  meetingId: number,
  enabled = true
): UseSpeakerInsightsReturn {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<SpeakerSortKey>("talk_time");

  const query = useQuery({
    queryKey: speakerInsightKeys.byId(meetingId),
    queryFn: () => getMeetingSpeakerInsights(meetingId),
    enabled: enabled && meetingId > 0,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 2000,
  });

  // Enrich
  const speakers: readonly EnrichedSpeaker[] = useMemo(() => {
    const raw = query.data?.speaker_insights?.speakers ?? [];
    const sorted = [...raw].sort((a, b) => b.talk_time_seconds - a.talk_time_seconds);
    return sorted.map((s, i): EnrichedSpeaker => ({
      ...s,
      rank: i,
      initials: getSpeakerInitials(s.speaker),
      color_index: getSpeakerColorIndex(s.speaker),
      formatted_talk_time: formatTalkTime(s.talk_time_seconds),
      action_count: s.action_items_owned.length,
      decision_count: s.decisions_made.length,
    }));
  }, [query.data]);

  // Overall stats
  const overallStats: SpeakerOverallStats | undefined = useMemo(() => {
    if (speakers.length === 0 && !query.isSuccess) return undefined;
    const totalWords = speakers.reduce((a, s) => a + s.word_count, 0);
    const totalActions = speakers.reduce((a, s) => a + s.action_count, 0);
    const avgTalk =
      speakers.length > 0
        ? speakers.reduce((a, s) => a + s.talk_time_seconds, 0) / speakers.length
        : 0;
    return {
      total_speakers: speakers.length,
      total_words: totalWords,
      total_actions: totalActions,
      avg_talk_time_seconds: avgTalk,
      dominant_speaker: query.data?.speaker_insights?.dominant_speaker ?? null,
      participation_balance:
        query.data?.speaker_insights?.participation_balance ?? "balanced",
    };
  }, [speakers, query.data, query.isSuccess]);

  // Filter + sort
  const filteredSpeakers: readonly EnrichedSpeaker[] = useMemo(() => {
    let result = speakers.slice();
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((s) => s.speaker.toLowerCase().includes(q));
    }
    const sorts: Record<SpeakerSortKey, (a: EnrichedSpeaker, b: EnrichedSpeaker) => number> = {
      talk_time:   (a, b) => b.talk_time_seconds - a.talk_time_seconds,
      words:       (a, b) => b.word_count - a.word_count,
      sentiment:   (a, b) => a.sentiment.localeCompare(b.sentiment),
      actions:     (a, b) => b.action_count - a.action_count,
      alphabetical:(a, b) => a.speaker.localeCompare(b.speaker),
    };
    return result.slice().sort(sorts[sortKey]);
  }, [speakers, searchQuery, sortKey]);

  const refetch = useCallback(() => void query.refetch(), [query]);

  return {
    speakers,
    filteredSpeakers,
    overallStats,
    dominantSpeaker: query.data?.speaker_insights?.dominant_speaker ?? null,
    searchQuery,
    setSearchQuery: useCallback((q: string) => setSearchQuery(q), []),
    sortKey,
    setSortKey: useCallback((k: SpeakerSortKey) => setSortKey(k), []),
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage: query.error?.message ?? null,
    refetch,
    meetingTitle: query.data?.title ?? `Meeting #${meetingId}`,
    meetingDuration: query.data?.duration ?? null,
  };
}
