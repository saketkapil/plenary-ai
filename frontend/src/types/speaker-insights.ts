/**
 * types/speaker-insights.ts
 *
 * UI-layer types for the Speaker Insights module (Module 6).
 * Source: MeetingIntelligenceResult.speaker_insights (SpeakerInsightsOutput)
 * via POST /meetings/{id}/intelligence.
 */

import type { SpeakerInsight, SpeakerInsightsOutput, Sentiment } from "@/types/intelligence";

export type { SpeakerInsight, SpeakerInsightsOutput, Sentiment };

// ---------------------------------------------------------------------------
// Enriched speaker — base + computed UI fields
// ---------------------------------------------------------------------------

export interface EnrichedSpeaker extends SpeakerInsight {
  /** 0-based rank by talk time (0 = most). */
  readonly rank: number;
  /** Avatar initials (≤2 chars). */
  readonly initials: string;
  /** Deterministic colour index (0–11). */
  readonly color_index: number;
  /** Formatted talk time string e.g. "4m 32s". */
  readonly formatted_talk_time: string;
  /** Total action items owned. */
  readonly action_count: number;
  /** Total decisions made. */
  readonly decision_count: number;
}

// ---------------------------------------------------------------------------
// Sort key
// ---------------------------------------------------------------------------

export type SpeakerSortKey =
  | "talk_time"
  | "words"
  | "sentiment"
  | "actions"
  | "alphabetical";

// ---------------------------------------------------------------------------
// Aggregate stats
// ---------------------------------------------------------------------------

export interface SpeakerOverallStats {
  readonly total_speakers: number;
  readonly total_words: number;
  readonly total_actions: number;
  readonly avg_talk_time_seconds: number;
  readonly dominant_speaker: string | null;
  readonly participation_balance: string;
}

// ---------------------------------------------------------------------------
// Hook return
// ---------------------------------------------------------------------------

export interface UseSpeakerInsightsReturn {
  readonly speakers: readonly EnrichedSpeaker[];
  readonly filteredSpeakers: readonly EnrichedSpeaker[];
  readonly overallStats: SpeakerOverallStats | undefined;
  readonly dominantSpeaker: string | null;
  readonly searchQuery: string;
  readonly setSearchQuery: (q: string) => void;
  readonly sortKey: SpeakerSortKey;
  readonly setSortKey: (k: SpeakerSortKey) => void;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage: string | null;
  readonly refetch: () => void;
  readonly meetingTitle: string;
  readonly meetingDuration: number | null;
}

// ---------------------------------------------------------------------------
// Colour palette — 12 distinct colours for speaker avatars
// ---------------------------------------------------------------------------

export const SPEAKER_PALETTE = [
  { bg: "bg-indigo-100",  text: "text-indigo-700",  hex: "#6366f1" },
  { bg: "bg-violet-100",  text: "text-violet-700",  hex: "#7c3aed" },
  { bg: "bg-emerald-100", text: "text-emerald-700", hex: "#059669" },
  { bg: "bg-amber-100",   text: "text-amber-700",   hex: "#d97706" },
  { bg: "bg-rose-100",    text: "text-rose-700",    hex: "#e11d48" },
  { bg: "bg-sky-100",     text: "text-sky-700",     hex: "#0284c7" },
  { bg: "bg-teal-100",    text: "text-teal-700",    hex: "#0d9488" },
  { bg: "bg-orange-100",  text: "text-orange-700",  hex: "#ea580c" },
  { bg: "bg-pink-100",    text: "text-pink-700",    hex: "#db2777" },
  { bg: "bg-cyan-100",    text: "text-cyan-700",    hex: "#0891b2" },
  { bg: "bg-lime-100",    text: "text-lime-700",    hex: "#65a30d" },
  { bg: "bg-fuchsia-100", text: "text-fuchsia-700", hex: "#a21caf" },
] as const;

// ---------------------------------------------------------------------------
// Sentiment display config
// ---------------------------------------------------------------------------

export const SENTIMENT_CONFIG: Readonly<Record<Sentiment, {
  label: string;
  color: string;
  hex: string;
  badge: string;
}>> = {
  positive: { label: "Positive", color: "text-emerald-600", hex: "#059669", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  neutral:  { label: "Neutral",  color: "text-slate-500",   hex: "#64748b", badge: "bg-slate-50 text-slate-600 border-slate-200" },
  negative: { label: "Negative", color: "text-red-600",     hex: "#dc2626", badge: "bg-red-50 text-red-700 border-red-200" },
  mixed:    { label: "Mixed",    color: "text-amber-600",   hex: "#d97706", badge: "bg-amber-50 text-amber-700 border-amber-200" },
} as const;

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

export function getSpeakerInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getSpeakerColorIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % SPEAKER_PALETTE.length;
}

export function formatTalkTime(seconds: number): string {
  if (seconds <= 0) return "0s";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
