/**
 * types/transcript.ts
 *
 * Canonical TypeScript interfaces for the Transcript Viewer module.
 * Mirrors backend API responses exactly — snake_case throughout.
 * All fields are readonly.
 *
 * API sources:
 *   GET /meetings/{id}/transcript  → TranscriptResponse
 *   GET /meetings/{id}             → MeetingMeta
 */

// ---------------------------------------------------------------------------
// API response types
// ---------------------------------------------------------------------------

/**
 * A single transcript segment from GET /meetings/{id}/transcript
 */
export interface TranscriptSegment {
  readonly id: number;
  readonly meeting_id: number;
  readonly speaker: string | null;
  readonly text: string;
  readonly start_time: number | null;
  readonly end_time: number | null;
  readonly created_at: string;
}

/**
 * Full response from GET /meetings/{id}/transcript
 */
export interface TranscriptResponse {
  readonly meeting_id: number;
  readonly segments: readonly TranscriptSegment[];
  readonly total: number;
}

/**
 * Meeting metadata from GET /meetings/{id}
 */
export interface MeetingMeta {
  readonly id: number;
  readonly title: string;
  readonly description: string | null;
  readonly status: string;
  readonly language: string | null;
  readonly duration: number | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly processing_completed_at: string | null;
}

// ---------------------------------------------------------------------------
// Derived / UI types
// ---------------------------------------------------------------------------

/**
 * A segment enriched with computed fields used throughout the UI.
 * Created once in the hook, passed to all components.
 */
export interface EnrichedSegment extends TranscriptSegment {
  /** Zero-based index in the full list — stable key for virtualisation. */
  readonly index: number;
  /** Pre-computed word count for display. */
  readonly word_count: number;
  /** Normalised speaker label — never null; falls back to "Unknown". */
  readonly speaker_label: string;
  /** Colour index assigned to this speaker (0–11). */
  readonly speaker_color_index: number;
  /** Speaker initials derived from speaker_label (max 2 chars). */
  readonly speaker_initials: string;
}

/**
 * Per-speaker aggregate statistics shown in the statistics panel.
 */
export interface SpeakerStat {
  readonly speaker_label: string;
  readonly color_index: number;
  readonly initials: string;
  readonly segment_count: number;
  readonly word_count: number;
  readonly talk_time_seconds: number;
  readonly talk_time_pct: number;
}

/**
 * Aggregated statistics derived from the full transcript.
 */
export interface TranscriptStats {
  readonly total_segments: number;
  readonly total_words: number;
  readonly total_speakers: number;
  readonly duration_seconds: number;
  readonly language: string | null;
  readonly speakers: readonly SpeakerStat[];
}

/**
 * Active filter state — driven by TranscriptFilters component.
 */
export interface TranscriptFilterState {
  readonly speaker: string | null;   // null = all speakers
  readonly sort: "asc" | "desc";
}

/**
 * Values returned by the useTranscript hook.
 */
export interface UseTranscriptReturn {
  /** All segments enriched with computed fields. */
  readonly segments: readonly EnrichedSegment[];
  /** Segments after applying search + filters. */
  readonly filteredSegments: readonly EnrichedSegment[];
  /** Per-index list of highlighted ranges for the current search query. */
  readonly highlights: Readonly<Record<number, readonly HighlightRange[]>>;
  /** Meeting metadata. */
  readonly meta: MeetingMeta | undefined;
  /** Computed statistics. */
  readonly stats: TranscriptStats | undefined;
  /** Current search query. */
  readonly searchQuery: string;
  /** Update the search query. */
  readonly setSearchQuery: (q: string) => void;
  /** Current filter state. */
  readonly filters: TranscriptFilterState;
  /** Update filter state. */
  readonly setFilters: (f: Partial<TranscriptFilterState>) => void;
  /** True while initial fetch is in flight. */
  readonly isLoading: boolean;
  /** True when fetch has failed. */
  readonly isError: boolean;
  /** Human-readable error message or null. */
  readonly errorMessage: string | null;
  /** Trigger a manual refetch. */
  readonly refetch: () => void;
  /** Total number of matching segments for the current search. */
  readonly matchCount: number;
  /** Index of the currently active search match (0-based). */
  readonly activeMatchIndex: number;
  /** Advance to next search match. */
  readonly nextMatch: () => void;
  /** Go to previous search match. */
  readonly prevMatch: () => void;
  /** All unique speaker labels for the filter dropdown. */
  readonly speakerOptions: readonly string[];
}

/**
 * A highlighted text range within a single segment.
 */
export interface HighlightRange {
  readonly start: number;
  readonly end: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * 12 distinct Tailwind colour palettes for speaker avatars.
 * Index is assigned deterministically per unique speaker label.
 */
export const SPEAKER_COLORS = [
  { bg: "bg-indigo-100",  text: "text-indigo-700",  ring: "ring-indigo-200"  },
  { bg: "bg-violet-100",  text: "text-violet-700",  ring: "ring-violet-200"  },
  { bg: "bg-emerald-100", text: "text-emerald-700", ring: "ring-emerald-200" },
  { bg: "bg-amber-100",   text: "text-amber-700",   ring: "ring-amber-200"   },
  { bg: "bg-rose-100",    text: "text-rose-700",    ring: "ring-rose-200"    },
  { bg: "bg-sky-100",     text: "text-sky-700",     ring: "ring-sky-200"     },
  { bg: "bg-teal-100",    text: "text-teal-700",    ring: "ring-teal-200"    },
  { bg: "bg-orange-100",  text: "text-orange-700",  ring: "ring-orange-200"  },
  { bg: "bg-pink-100",    text: "text-pink-700",    ring: "ring-pink-200"    },
  { bg: "bg-cyan-100",    text: "text-cyan-700",    ring: "ring-cyan-200"    },
  { bg: "bg-lime-100",    text: "text-lime-700",    ring: "ring-lime-200"    },
  { bg: "bg-fuchsia-100", text: "text-fuchsia-700", ring: "ring-fuchsia-200" },
] as const;

// ---------------------------------------------------------------------------
// Pure utility functions (no React dependencies)
// ---------------------------------------------------------------------------

/**
 * Assign a stable 0-based color index to a speaker label.
 * Same label always gets the same index regardless of ordering.
 */
export function getSpeakerColorIndex(label: string): number {
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  }
  return hash % SPEAKER_COLORS.length;
}

/**
 * Derive ≤2-char initials from a speaker label.
 * "Speaker 1"  → "S1"
 * "John Smith" → "JS"
 * "Alice"      → "Al"
 */
export function getSpeakerInitials(label: string): string {
  const parts = label.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Count words in a string.
 */
export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Format seconds as HH:MM:SS (or MM:SS when < 1 hour).
 */
export function formatTimestamp(seconds: number | null): string {
  if (seconds === null || seconds < 0) return "00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Format seconds as human-readable duration (e.g. "1h 4m", "32m 10s").
 */
export function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/**
 * Find all non-overlapping ranges of `query` inside `text` (case-insensitive).
 */
export function findHighlightRanges(
  text: string,
  query: string
): HighlightRange[] {
  if (!query.trim()) return [];
  const ranges: HighlightRange[] = [];
  const lower = text.toLowerCase();
  const lowerQuery = query.toLowerCase().trim();
  let idx = 0;
  while (idx < lower.length) {
    const pos = lower.indexOf(lowerQuery, idx);
    if (pos === -1) break;
    ranges.push({ start: pos, end: pos + lowerQuery.length });
    idx = pos + lowerQuery.length;
  }
  return ranges;
}

/**
 * Enrich a raw segment with computed display fields.
 */
export function enrichSegment(
  seg: TranscriptSegment,
  index: number,
  speakerOrder: Map<string, number>
): EnrichedSegment {
  const label = seg.speaker?.trim() || "Unknown";
  return {
    ...seg,
    index,
    word_count: countWords(seg.text),
    speaker_label: label,
    speaker_color_index: getSpeakerColorIndex(label),
    speaker_initials: getSpeakerInitials(label),
  };
}

/**
 * Build a Map from speaker label → stable order index (first-seen order).
 */
export function buildSpeakerOrderMap(
  segments: readonly TranscriptSegment[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const seg of segments) {
    const label = seg.speaker?.trim() || "Unknown";
    if (!map.has(label)) {
      map.set(label, map.size);
    }
  }
  return map;
}

/**
 * Compute aggregate TranscriptStats from enriched segments + meeting meta.
 */
export function computeStats(
  segments: readonly EnrichedSegment[],
  meta: MeetingMeta | undefined
): TranscriptStats {
  const speakerMap = new Map<
    string,
    { count: number; words: number; time: number; colorIndex: number; initials: string }
  >();

  let totalWords = 0;

  for (const seg of segments) {
    totalWords += seg.word_count;
    const existing = speakerMap.get(seg.speaker_label);
    const talkTime =
      seg.start_time !== null && seg.end_time !== null
        ? Math.max(0, seg.end_time - seg.start_time)
        : 0;
    if (existing) {
      existing.count += 1;
      existing.words += seg.word_count;
      existing.time += talkTime;
    } else {
      speakerMap.set(seg.speaker_label, {
        count: 1,
        words: seg.word_count,
        time: talkTime,
        colorIndex: seg.speaker_color_index,
        initials: seg.speaker_initials,
      });
    }
  }

  const totalTime = meta?.duration ?? 0;

  const speakers: SpeakerStat[] = Array.from(speakerMap.entries()).map(
    ([label, data]) => ({
      speaker_label: label,
      color_index: data.colorIndex,
      initials: data.initials,
      segment_count: data.count,
      word_count: data.words,
      talk_time_seconds: data.time,
      talk_time_pct:
        totalTime > 0 ? Math.round((data.time / totalTime) * 100) : 0,
    })
  );

  return {
    total_segments: segments.length,
    total_words: totalWords,
    total_speakers: speakerMap.size,
    duration_seconds: totalTime,
    language: meta?.language ?? null,
    speakers,
  };
}
