/**
 * types/timeline.ts
 *
 * UI-layer types for the Meeting Timeline module (Module 5).
 *
 * Source data comes from POST /meetings/{id}/intelligence via
 * MeetingIntelligenceResult.timeline (TimelineOutput).
 *
 * Re-exports base TimelineEvent / TimelineEventType from intelligence.ts
 * and adds UI-only computed fields and filter state.
 */

import type {
  TimelineEvent,
  TimelineEventType,
  Priority,
} from "@/types/intelligence";

export type { TimelineEvent, TimelineEventType };

// ---------------------------------------------------------------------------
// Enriched timeline event — base + computed UI fields
// ---------------------------------------------------------------------------

export interface EnrichedTimelineEvent extends TimelineEvent {
  /** Zero-based index (stable list key). */
  readonly index: number;
  /** Normalised speaker label (falls back to "Unknown"). */
  readonly speaker_label: string;
  /** Speaker colour index (0–11). */
  readonly speaker_color_index: number;
  /** Speaker initials (≤2 chars). */
  readonly speaker_initials: string;
  /** Formatted timestamp string e.g. "02:34". */
  readonly formatted_time: string;
  /** Derived importance from event_type. */
  readonly importance: Priority;
}

// ---------------------------------------------------------------------------
// Filter state
// ---------------------------------------------------------------------------

export type TimelineSortKey = "chronological" | "reverse";

export interface TimelineFilterState {
  readonly speaker: string | null;           // null = all
  readonly eventType: TimelineEventType | null; // null = all
  readonly sort: TimelineSortKey;
}

// ---------------------------------------------------------------------------
// Hook return
// ---------------------------------------------------------------------------

export interface UseTimelineReturn {
  /** All enriched events (un-filtered). */
  readonly events: readonly EnrichedTimelineEvent[];
  /** Events after applying filters + search. */
  readonly filteredEvents: readonly EnrichedTimelineEvent[];
  /** Current search query. */
  readonly searchQuery: string;
  /** Update search. */
  readonly setSearchQuery: (q: string) => void;
  /** Current filters. */
  readonly filters: TimelineFilterState;
  /** Patch filters. */
  readonly setFilters: (patch: Partial<TimelineFilterState>) => void;
  /** Indices of events that match the current search query. */
  readonly matchingIndices: readonly number[];
  /** Index of the active search match (for auto-scroll). */
  readonly activeMatchIndex: number;
  /** Advance to next match. */
  readonly nextMatch: () => void;
  /** Go to previous match. */
  readonly prevMatch: () => void;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage: string | null;
  readonly refetch: () => void;
  /** All unique speaker labels. */
  readonly speakerOptions: readonly string[];
  /** All event types present in this meeting. */
  readonly typeOptions: readonly TimelineEventType[];
  /** Aggregate statistics. */
  readonly stats: TimelineStats;
  /** Meeting title for header. */
  readonly meetingTitle: string;
  /** Meeting duration in seconds. */
  readonly meetingDuration: number | null;
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export interface TimelineStats {
  readonly totalEvents: number;
  readonly totalSpeakers: number;
  readonly durationSeconds: number | null;
  readonly mostActiveSpeaker: string | null;
  readonly mostDecisions: string | null;
  readonly byType: Readonly<Partial<Record<TimelineEventType, number>>>;
}

// ---------------------------------------------------------------------------
// Event type display config
// ---------------------------------------------------------------------------

export interface TimelineEventConfig {
  readonly label: string;
  readonly colorClass: string;     // badge
  readonly iconClass: string;      // icon color
  readonly dotBg: string;          // dot background
  readonly dotBorder: string;      // dot border
  readonly lineColor: string;      // connector line color
}

export const TIMELINE_EVENT_CONFIG: Readonly<Record<TimelineEventType, TimelineEventConfig>> = {
  decision: {
    label: "Decision",
    colorClass: "bg-amber-50 text-amber-700 border-amber-200",
    iconClass: "text-amber-600",
    dotBg: "bg-amber-100",
    dotBorder: "border-amber-300",
    lineColor: "bg-amber-200",
  },
  action_assigned: {
    label: "Action Item",
    colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    iconClass: "text-emerald-600",
    dotBg: "bg-emerald-100",
    dotBorder: "border-emerald-300",
    lineColor: "bg-emerald-200",
  },
  risk_raised: {
    label: "Risk",
    colorClass: "bg-red-50 text-red-700 border-red-200",
    iconClass: "text-red-500",
    dotBg: "bg-red-100",
    dotBorder: "border-red-300",
    lineColor: "bg-red-200",
  },
  topic_transition: {
    label: "Topic Change",
    colorClass: "bg-blue-50 text-blue-700 border-blue-200",
    iconClass: "text-blue-500",
    dotBg: "bg-blue-100",
    dotBorder: "border-blue-300",
    lineColor: "bg-blue-200",
  },
  key_moment: {
    label: "Key Moment",
    colorClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    iconClass: "text-indigo-600",
    dotBg: "bg-indigo-100",
    dotBorder: "border-indigo-300",
    lineColor: "bg-indigo-200",
  },
} as const;

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------

/**
 * Map event type to importance for display.
 */
export function getEventImportance(type: TimelineEventType): Priority {
  if (type === "risk_raised") return "high";
  if (type === "decision" || type === "key_moment") return "medium";
  return "low";
}
