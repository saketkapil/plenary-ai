/**
 * hooks/useMeetingResult.ts
 *
 * React Query hook for fetching the pipeline result of a processed meeting.
 * Wraps GET /meetings/{id}/result via the intelligence service.
 *
 * Returns typed data, loading state, error state, and a refetch function.
 * Never exposes raw axios responses — all data is typed and normalized.
 */

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { getMeetingResult } from "@/services/intelligence.service";
import type { MeetingPipelineResult } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Query key factory — stable, serializable, cache-safe
// ---------------------------------------------------------------------------

export const meetingResultKeys = {
  all: ["meeting-result"] as const,
  byId: (meetingId: number) =>
    [...meetingResultKeys.all, meetingId] as const,
} as const;

// ---------------------------------------------------------------------------
// Hook options
// ---------------------------------------------------------------------------

interface UseMeetingResultOptions {
  /** Disable the query (e.g. while meetingId is not yet available). */
  readonly enabled?: boolean;
  /**
   * How long cached data is considered fresh before a background refetch.
   * Defaults to 3 minutes — pipeline results don't change after processing.
   */
  readonly staleTime?: number;
}

// ---------------------------------------------------------------------------
// Return shape
// ---------------------------------------------------------------------------

interface UseMeetingResultReturn {
  /** Typed pipeline result data, undefined while loading or on error. */
  readonly data: MeetingPipelineResult | undefined;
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
  /** Manually trigger a refetch. */
  readonly refetch: () => void;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Fetch pipeline result for a meeting.
 *
 * Use this to access:
 *   - Transcript (raw and cleaned)
 *   - Speaker transcript
 *   - OCR results
 *   - Language and duration
 *   - Meeting processing status
 *
 * @param meetingId - The meeting to fetch results for.
 * @param options   - Optional configuration for query behavior.
 */
export function useMeetingResult(
  meetingId: number,
  options: UseMeetingResultOptions = {}
): UseMeetingResultReturn {
  const { enabled = true, staleTime = 3 * 60 * 1000 } = options;

  const query: UseQueryResult<MeetingPipelineResult, Error> = useQuery({
    queryKey: meetingResultKeys.byId(meetingId),
    queryFn: () => getMeetingResult(meetingId),
    enabled: enabled && meetingId > 0,
    staleTime,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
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
