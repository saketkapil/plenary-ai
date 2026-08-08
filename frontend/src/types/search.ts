/**
 * types/search.ts
 *
 * UI-layer types for Module 9 — Global AI Search.
 *
 * Two data sources:
 *   1. GET /search?q=   → SearchResponse (meeting-level ILIKE search)
 *   2. Client-side search across cached intelligence + action items +
 *      decisions + questions fetched per-meeting for rich content search.
 */

// ---------------------------------------------------------------------------
// Backend API types (GET /search)
// ---------------------------------------------------------------------------

/** One meeting result from GET /search */
export interface MeetingSearchResult {
  readonly id: number;
  readonly title: string;
  readonly description: string | null;
  readonly status: string;
  readonly progress: number;
  readonly created_at: string;
}

/** Response from GET /search */
export interface SearchResponse {
  readonly results: readonly MeetingSearchResult[];
  readonly total: number;
  readonly query: string;
}

// ---------------------------------------------------------------------------
// Unified UI result types
// ---------------------------------------------------------------------------

export type SearchResultType =
  | "meeting"
  | "transcript"
  | "action_item"
  | "decision"
  | "question"
  | "recommendation"
  | "risk";

/** A single unified search result shown in the UI */
export interface UnifiedSearchResult {
  /** Stable key for React lists */
  readonly id: string;
  readonly type: SearchResultType;
  /** Primary display text */
  readonly title: string;
  /** Secondary preview text */
  readonly preview: string | null;
  /** Speaker attribution (transcripts / decisions) */
  readonly speaker: string | null;
  /** Timestamp in seconds */
  readonly timestamp: number | null;
  /** Human-formatted timestamp */
  readonly formatted_time: string | null;
  /** The meeting this result belongs to */
  readonly meeting_id: number;
  readonly meeting_title: string;
  /** ISO string */
  readonly created_at: string | null;
  /** 0-1 relevance / similarity score (null = not applicable) */
  readonly score: number | null;
  /** Priority label for action items / recommendations */
  readonly priority: string | null;
  /** The original matched search terms (for highlight) */
  readonly matched_terms: readonly string[];
}

/** Grouped results for display */
export interface SearchGroup {
  readonly type: SearchResultType;
  readonly label: string;
  readonly results: readonly UnifiedSearchResult[];
  readonly totalCount: number;
}

// ---------------------------------------------------------------------------
// Filter + Sort state
// ---------------------------------------------------------------------------

export type SearchSortKey = "relevance" | "newest" | "oldest" | "alphabetical";

export interface SearchFilterState {
  readonly types: readonly SearchResultType[];  // empty = all
  readonly sort: SearchSortKey;
}

// ---------------------------------------------------------------------------
// Recent searches (localStorage)
// ---------------------------------------------------------------------------

export interface RecentSearch {
  readonly query: string;
  readonly timestamp: string; // ISO
}

export const RECENT_SEARCHES_KEY = "plenary_recent_searches";
export const MAX_RECENT_SEARCHES = 8;

// ---------------------------------------------------------------------------
// Hook return
// ---------------------------------------------------------------------------

export interface UseGlobalSearchReturn {
  readonly query: string;
  readonly setQuery: (q: string) => void;
  readonly results: readonly UnifiedSearchResult[];
  readonly groups: readonly SearchGroup[];
  readonly filters: SearchFilterState;
  readonly setFilters: (patch: Partial<SearchFilterState>) => void;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage: string | null;
  readonly totalCount: number;
  readonly recentSearches: readonly RecentSearch[];
  readonly clearRecentSearches: () => void;
  readonly removeRecentSearch: (query: string) => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const TYPE_LABELS: Readonly<Record<SearchResultType, string>> = {
  meeting:        "Meetings",
  transcript:     "Transcript",
  action_item:    "Action Items",
  decision:       "Decisions",
  question:       "Q&A",
  recommendation: "Recommendations",
  risk:           "Risks",
} as const;

export const EXAMPLE_SEARCHES = [
  "What decisions were made?",
  "Action items for next week",
  "Key risks identified",
  "Speaker insights",
  "Follow-up tasks",
  "Budget discussions",
] as const;
