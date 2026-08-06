/**
 * types/decision.ts
 *
 * UI-layer types for the Decision Center module (Module 4).
 *
 * Source data comes from POST /meetings/{id}/intelligence via
 * MeetingIntelligenceResult.decisions (DecisionOutput).
 *
 * We re-export the base Decision type from intelligence.ts and layer
 * additional UI-only computed fields on top via EnrichedDecision.
 */

import type { Decision, DecisionType, Priority } from "@/types/intelligence";

export type { Decision, DecisionType };

// ---------------------------------------------------------------------------
// UI enums
// ---------------------------------------------------------------------------

export type DecisionSortKey =
  | "newest"
  | "oldest"
  | "type"
  | "participants";

// ---------------------------------------------------------------------------
// Enriched decision — base Decision + computed UI fields
// ---------------------------------------------------------------------------

export interface EnrichedDecision extends Decision {
  /** Zero-based index within the original decisions array (stable list key). */
  readonly index: number;
  /** Normalised display title derived from first sentence of description. */
  readonly title: string;
  /** Primary participant label (first in participants list, or "Unknown"). */
  readonly primary_speaker: string;
  /** Colour index for speaker avatar (0–11). */
  readonly speaker_color_index: number;
  /** Speaker initials (≤2 chars). */
  readonly speaker_initials: string;
  /** Timestamp in seconds from transcript reference (null if unavailable). */
  readonly timestamp_seconds: number | null;
  /** Human-readable importance derived from decision_type. */
  readonly importance: Priority;
}

// ---------------------------------------------------------------------------
// Filter state
// ---------------------------------------------------------------------------

export interface DecisionFilterState {
  readonly speaker: string | null;      // null = all speakers
  readonly type: DecisionType | null;   // null = all types
  readonly sort: DecisionSortKey;
}

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

export interface UseDecisionsReturn {
  /** All enriched decisions (un-filtered). */
  readonly decisions: readonly EnrichedDecision[];
  /** Decisions after applying filters + search. */
  readonly filteredDecisions: readonly EnrichedDecision[];
  /** Current search query string. */
  readonly searchQuery: string;
  /** Update search query. */
  readonly setSearchQuery: (q: string) => void;
  /** Current filter state. */
  readonly filters: DecisionFilterState;
  /** Patch filter state. */
  readonly setFilters: (patch: Partial<DecisionFilterState>) => void;
  /** True while fetching for the first time. */
  readonly isLoading: boolean;
  /** True when the query has failed. */
  readonly isError: boolean;
  /** Human-readable error message or null. */
  readonly errorMessage: string | null;
  /** Trigger manual refetch. */
  readonly refetch: () => void;
  /** All unique speaker labels for filter dropdown. */
  readonly speakerOptions: readonly string[];
  /** All unique decision types present in this meeting. */
  readonly typeOptions: readonly DecisionType[];
  /** Aggregate statistics. */
  readonly stats: DecisionStats;
  /** Meeting title for page header. */
  readonly meetingTitle: string;
  /** Meeting duration in seconds. */
  readonly meetingDuration: number | null;
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export interface DecisionStats {
  readonly total: number;
  readonly byType: Readonly<Record<DecisionType, number>>;
  readonly uniqueSpeakers: number;
  readonly mostActive: string | null;
}

// ---------------------------------------------------------------------------
// Decision type display config
// ---------------------------------------------------------------------------

export interface DecisionTypeConfig {
  readonly label: string;
  readonly colorClass: string;     // badge bg/text/border
  readonly iconClass: string;      // icon color
  readonly dotClass: string;       // timeline dot bg/border
}

export const DECISION_TYPE_CONFIG: Readonly<Record<DecisionType, DecisionTypeConfig>> = {
  decision: {
    label: "Decision",
    colorClass: "bg-amber-50 text-amber-700 border-amber-200",
    iconClass: "text-amber-600",
    dotClass: "bg-amber-100 border-amber-300",
  },
  agreement: {
    label: "Agreement",
    colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    iconClass: "text-emerald-600",
    dotClass: "bg-emerald-100 border-emerald-300",
  },
  conclusion: {
    label: "Conclusion",
    colorClass: "bg-blue-50 text-blue-700 border-blue-200",
    iconClass: "text-blue-600",
    dotClass: "bg-blue-100 border-blue-300",
  },
  approval: {
    label: "Approval",
    colorClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    iconClass: "text-indigo-600",
    dotClass: "bg-indigo-100 border-indigo-300",
  },
  rejection: {
    label: "Rejected",
    colorClass: "bg-red-50 text-red-700 border-red-200",
    iconClass: "text-red-600",
    dotClass: "bg-red-100 border-red-300",
  },
} as const;

// ---------------------------------------------------------------------------
// Pure utility functions
// ---------------------------------------------------------------------------

/**
 * Derive a short display title from a decision description.
 * Takes the first sentence (up to 80 chars), trims punctuation.
 */
export function deriveTitle(description: string): string {
  if (!description) return "Untitled Decision";
  const firstSentence = description.split(/[.!?]/)[0].trim();
  if (firstSentence.length <= 80) return firstSentence;
  return firstSentence.slice(0, 77) + "…";
}

/**
 * Map decision_type to a UI importance label.
 * approval/agreement → high, decision/conclusion → medium, rejection → low
 */
export function getImportanceFromType(type: DecisionType): Priority {
  if (type === "approval" || type === "agreement") return "high";
  if (type === "decision" || type === "conclusion") return "medium";
  return "low";
}
