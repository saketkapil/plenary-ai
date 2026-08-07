/**
 * services/recommendations.service.ts
 *
 * Thin wrapper over the intelligence endpoint for Module 8.
 * Reuses intelligenceClient and getMeetingIntelligence from intelligence.service.ts.
 */

import {
  getMeetingIntelligence,
  getMeetingMetadata,
} from "@/services/intelligence.service";
import type { MeetingIntelligenceResult } from "@/types/intelligence";

export interface RecommendationsPayload {
  readonly intelligence: MeetingIntelligenceResult;
  readonly title: string;
  readonly duration: number | null;
}

export async function getMeetingRecommendations(
  meetingId: number
): Promise<RecommendationsPayload> {
  const [intelligence, meta] = await Promise.all([
    getMeetingIntelligence(meetingId),
    getMeetingMetadata(meetingId),
  ]);
  return {
    intelligence,
    title: meta.title,
    duration: meta.duration,
  };
}
