/**
 * services/analytics.service.ts
 *
 * Fetches full intelligence + pipeline result for Analytics Dashboard.
 * Reuses intelligenceClient from intelligence.service.ts.
 */

import type { MeetingIntelligenceResult, MeetingPipelineResult } from "@/types/intelligence";
import {
  getMeetingIntelligence,
  getMeetingResult,
  getMeetingMetadata,
} from "@/services/intelligence.service";

export interface AnalyticsPayload {
  readonly intelligence: MeetingIntelligenceResult;
  readonly result: MeetingPipelineResult;
  readonly title: string;
}

export async function getMeetingAnalytics(meetingId: number): Promise<AnalyticsPayload> {
  const [intelligence, result, meta] = await Promise.all([
    getMeetingIntelligence(meetingId),
    getMeetingResult(meetingId),
    getMeetingMetadata(meetingId),
  ]);
  return { intelligence, result, title: meta.title };
}
