/**
 * services/timeline.service.ts
 *
 * Service layer for Meeting Timeline data.
 *
 * Timeline events are NOT served by a dedicated REST endpoint.
 * They come from POST /meetings/{id}/intelligence as part of the full
 * MeetingIntelligenceResult (result.timeline). This service provides a
 * typed helper that extracts only the timeline slice.
 *
 * Also re-exports getMeetingMetadata for the page header.
 */

import type { TimelineOutput } from "@/types/intelligence";
import {
  getMeetingIntelligence,
  getMeetingMetadata,
  intelligenceClient,
} from "@/services/intelligence.service";

export { intelligenceClient, getMeetingMetadata };

// ---------------------------------------------------------------------------
// Typed extraction helpers
// ---------------------------------------------------------------------------

/**
 * Fetch full intelligence for a meeting and extract only the timeline slice.
 *
 * POST /meetings/{id}/intelligence → result.timeline
 *
 * Returns null when no timeline was generated (short meeting / agent error).
 *
 * @throws {Error} Normalized error message from intelligenceClient
 */
export async function getMeetingTimeline(
  meetingId: number
): Promise<TimelineOutput | null> {
  const intelligence = await getMeetingIntelligence(meetingId);
  return intelligence.timeline ?? null;
}

/**
 * Fetch full intelligence and extract timeline + meeting metadata in a
 * single call. Avoids a second GET /meetings/{id} round-trip.
 */
export async function getMeetingTimelineWithMeta(meetingId: number): Promise<{
  timeline: TimelineOutput | null;
  title: string;
  duration: number | null;
}> {
  const [intelligence, meta] = await Promise.all([
    getMeetingIntelligence(meetingId),
    getMeetingMetadata(meetingId),
  ]);

  return {
    timeline: intelligence.timeline ?? null,
    title: meta.title,
    duration: meta.duration,
  };
}
