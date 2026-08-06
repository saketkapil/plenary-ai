/**
 * services/speaker-insights.service.ts
 *
 * Thin wrapper — extracts speaker_insights slice from the intelligence
 * endpoint. Reuses intelligenceClient from intelligence.service.ts.
 */

import type { SpeakerInsightsOutput } from "@/types/intelligence";
import {
  getMeetingIntelligence,
  getMeetingMetadata,
} from "@/services/intelligence.service";

export async function getMeetingSpeakerInsights(meetingId: number): Promise<{
  speaker_insights: SpeakerInsightsOutput | null;
  title: string;
  duration: number | null;
}> {
  const [intel, meta] = await Promise.all([
    getMeetingIntelligence(meetingId),
    getMeetingMetadata(meetingId),
  ]);
  return {
    speaker_insights: intel.speaker_insights ?? null,
    title: meta.title,
    duration: meta.duration,
  };
}
