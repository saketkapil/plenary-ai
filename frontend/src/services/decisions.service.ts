/**
 * services/decisions.service.ts
 *
 * Service layer for Decision Center data.
 *
 * Decisions are NOT served by a dedicated REST endpoint.
 * They come from POST /meetings/{id}/intelligence as part of the full
 * MeetingIntelligenceResult. This service re-exports the shared
 * intelligenceClient and provides a typed helper that extracts only
 * the decisions slice — keeping the hook thin and testable.
 *
 * Also re-exports getMeetingMetadata for the page header.
 */

import type { DecisionOutput } from "@/types/intelligence";
import {
  getMeetingIntelligence,
  getMeetingMetadata,
  intelligenceClient,
} from "@/services/intelligence.service";

export { intelligenceClient, getMeetingMetadata };

// ---------------------------------------------------------------------------
// Typed extraction helper
// ---------------------------------------------------------------------------

/**
 * Fetch full intelligence for a meeting and extract only the decisions slice.
 *
 * POST /meetings/{id}/intelligence → result.decisions
 *
 * Returns null when the intelligence result has no decisions (e.g. not yet
 * generated or agent failed gracefully).
 *
 * @throws {Error} Normalized error message from intelligenceClient
 */
export async function getMeetingDecisions(
  meetingId: number
): Promise<DecisionOutput | null> {
  const intelligence = await getMeetingIntelligence(meetingId);
  return intelligence.decisions ?? null;
}

/**
 * Fetch full intelligence and extract meeting title + duration together
 * with the decisions — avoids a second network call.
 *
 * Returns both so the hook can populate the page header without an
 * additional GET /meetings/{id} request.
 */
export async function getMeetingDecisionsWithMeta(meetingId: number): Promise<{
  decisions: DecisionOutput | null;
  title: string;
  duration: number | null;
}> {
  const [intelligence, meta] = await Promise.all([
    getMeetingIntelligence(meetingId),
    getMeetingMetadata(meetingId),
  ]);

  return {
    decisions: intelligence.decisions ?? null,
    title: meta.title,
    duration: meta.duration,
  };
}
