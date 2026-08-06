/**
 * hooks/useMeetingSummary.ts
 *
 * React Query hook for fetching all AI-generated intelligence for a meeting.
 * Wraps POST /meetings/{id}/intelligence via the intelligence service.
 *
 * "Summary" here refers to the full intelligence result — executive brief,
 * summary, action items, decisions, risks, recommendations, timeline, and
 * speaker insights — all returned from the single intelligence endpoint.
 *
 * Returns typed data, loading state, error state, and a refetch function.
 * Never exposes raw axios responses — all data is typed and normalized.
 */

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { getMeetingIntelligence } from "@/services/intelligence.service";
import type { MeetingIntelligenceResult } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Query key factory
// ---------------------------------------------------------------------------

export const meetingIntelligenceKeys = {
  all: ["meeting-intelligence"] as const,
  byId: (meetingId: number) =>
    [...meetingIntelligenceKeys.all, meetingId] as const,
} as const;

// ---------------------------------------------------------------------------
// Hook options
// ---------------------------------------------------------------------------

interface UseMeetingSummaryOptions {
  /** Disable the query (e.g. while meetingId is not yet available). */
  readonly enabled?: boolean;
  /**
   * How long cached data is considered fresh before a background refetch.
   * Defaults to 5 minutes — intelligence results are expensive to compute.
   */
  readonly staleTime?: number;
}

// ---------------------------------------------------------------------------
// Return shape
// ---------------------------------------------------------------------------

interface UseMeetingSummaryReturn {
  /** Full intelligence result, undefined while loading or on error. */
  readonly data: MeetingIntelligenceResult | undefined;
  /** True while the initial fetch is in flight. */
  readonly isLoading: boolean;
  /** True while any fetch (initial or background) is in flight. */
  readonly isFetching: boolean;
  /** True when data has been successfully loaded at least once. */
  readonly isSuccess: boolean;
  /** True when the query encountered an error. */
  readonly isError: boolean;
  /** Normalized error message string, or null when no error. */
  readonly errorMessage: string | null;
  /** Manually trigger a refetch of the intelligence result. */
  readonly refetch: () => void;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Fetch full AI intelligence for a meeting.
 *
 * Use this to access:
 *   - Executive brief
 *   - Detailed summary
 *   - Key highlights
 *   - Action items
 *   - Key decisions
 *   - Risk analysis
 *   - Recommendations
 *   - Meeting timeline
 *   - Speaker insights
 *   - Meeting insights (sentiment, effectiveness)
 *
 * @param meetingId - The meeting to fetch intelligence for.
 * @param options   - Optional configuration for query behavior.
 */
export function useMeetingSummary(
  meetingId: number,
  options: UseMeetingSummaryOptions = {}
): UseMeetingSummaryReturn {
  const { enabled = true, staleTime = 5 * 60 * 1000 } = options;

  const query: UseQueryResult<MeetingIntelligenceResult, Error> = useQuery({
    queryKey: meetingIntelligenceKeys.byId(meetingId),
    queryFn: () => getMeetingIntelligence(meetingId),
    enabled: enabled && meetingId > 0,
    staleTime,
    // Intelligence is expensive — only retry once on failure
    retry: 1,
    retryDelay: 2000,
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isSuccess: query.isSuccess,
    isError: query.isError,
    errorMessage: query.error?.message ?? null,
    refetch: () => void query.refetch(),
  };
}
