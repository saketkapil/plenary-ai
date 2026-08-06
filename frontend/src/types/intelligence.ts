/**
 * types/intelligence.ts
 *
 * Canonical TypeScript interfaces for the Meeting Intelligence module.
 * These types mirror the backend Pydantic schemas exactly.
 * All fields are readonly. Optional fields match backend Optional[...] declarations.
 *
 * Sources:
 *   backend/services/agents/schemas.py
 *   backend/schemas/meeting.py (PipelineResultResponse)
 */

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

export interface TranscriptRef {
  readonly chunk_id: number | null;
  readonly start_time: number | null;
  readonly end_time: number | null;
  readonly quote: string | null;
}

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export type AgentCapability =
  | "summarizer"
  | "action_item"
  | "decision"
  | "risk"
  | "qa"
  | "follow_up"
  | "insights"
  | "recommendations";

export type Priority = "high" | "medium" | "low";

export type Severity = "critical" | "high" | "medium" | "low";

export type Sentiment = "positive" | "neutral" | "negative" | "mixed";

export type MeetingEffectiveness = "high" | "medium" | "low";

export type ParticipationBalance = "balanced" | "unbalanced" | "dominated";

export type TimelineEventType =
  | "topic_transition"
  | "decision"
  | "risk_raised"
  | "action_assigned"
  | "key_moment";

export type DecisionType =
  | "decision"
  | "agreement"
  | "conclusion"
  | "approval"
  | "rejection";

export type RiskType =
  | "risk"
  | "blocker"
  | "dependency"
  | "escalation"
  | "unresolved_issue";

export type ActionItemStatus = "open" | "in_progress" | "done";

export type RecommendationCategory =
  | "process"
  | "ownership"
  | "risk_mitigation"
  | "communication"
  | "follow_up";

export type MeetingStatus =
  | "pending"
  | "uploaded"
  | "queued"
  | "processing"
  | "transcribed"
  | "diarized"
  | "ocr_complete"
  | "completed"
  | "embedding_complete"
  | "summary_ready"
  | "failed";

// ---------------------------------------------------------------------------
// Summarizer
// ---------------------------------------------------------------------------

export interface TopicSummary {
  readonly topic: string;
  readonly summary: string;
}

export interface SummarizerOutput {
  readonly schema_version: "1.0" | "1.1";
  readonly executive_summary: string;
  readonly detailed_summary: string;
  readonly key_highlights: readonly string[];
  readonly discussion_points: readonly string[];
  readonly topic_summaries: readonly TopicSummary[];
  readonly executive_brief: string;
}

// ---------------------------------------------------------------------------
// Action Items
// ---------------------------------------------------------------------------

export interface ActionItem {
  readonly task: string;
  readonly owner: string | null;
  readonly deadline: string | null;
  readonly priority: Priority;
  readonly status: ActionItemStatus;
  readonly source: TranscriptRef | null;
}

export interface ActionItemOutput {
  readonly schema_version: "1.0";
  readonly action_items: readonly ActionItem[];
  readonly total: number;
}

// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------

export interface Decision {
  readonly description: string;
  readonly decision_type: DecisionType;
  readonly participants: readonly string[];
  readonly source: TranscriptRef;
}

export interface DecisionOutput {
  readonly schema_version: "1.0";
  readonly decisions: readonly Decision[];
  readonly total: number;
}

// ---------------------------------------------------------------------------
// Risks
// ---------------------------------------------------------------------------

export interface RiskItem {
  readonly description: string;
  readonly risk_type: RiskType;
  readonly severity: Severity;
  readonly mitigation: string | null;
  readonly owner: string | null;
  readonly source: TranscriptRef;
}

export interface RiskOutput {
  readonly schema_version: "1.0";
  readonly risks: readonly RiskItem[];
  readonly total: number;
  readonly critical_count: number;
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

export interface TimelineEvent {
  readonly timestamp: number;
  readonly event_type: TimelineEventType;
  readonly description: string;
  readonly speaker: string | null;
  readonly reference: TranscriptRef | null;
}

export interface TimelineOutput {
  readonly schema_version: "1.1";
  readonly events: readonly TimelineEvent[];
  readonly total: number;
}

// ---------------------------------------------------------------------------
// Speaker Insights
// ---------------------------------------------------------------------------

export interface SpeakerInsight {
  readonly speaker: string;
  readonly talk_time_seconds: number;
  readonly talk_time_pct: number;
  readonly word_count: number;
  readonly chunk_count: number;
  readonly key_points: readonly string[];
  readonly action_items_owned: readonly string[];
  readonly decisions_made: readonly string[];
  readonly sentiment: Sentiment;
}

export interface SpeakerInsightsOutput {
  readonly schema_version: "1.1";
  readonly speakers: readonly SpeakerInsight[];
  readonly total_speakers: number;
  readonly dominant_speaker: string | null;
  readonly participation_balance: ParticipationBalance;
}

// ---------------------------------------------------------------------------
// Meeting Insights
// ---------------------------------------------------------------------------

export interface SentimentShift {
  readonly timestamp: number | null;
  readonly from_tone: string;
  readonly to_tone: string;
  readonly trigger: string | null;
}

export interface RecurringTopic {
  readonly topic: string;
  readonly occurrences: number;
  readonly chunk_ids: readonly number[];
  readonly significance: "high" | "medium" | "low";
}

export interface InsightsOutput {
  readonly schema_version: "1.1";
  readonly overall_sentiment: Sentiment;
  readonly sentiment_shifts: readonly SentimentShift[];
  readonly recurring_topics: readonly RecurringTopic[];
  readonly participation_note: string;
  readonly meeting_effectiveness: MeetingEffectiveness;
  readonly effectiveness_reason: string;
  readonly key_tensions: readonly string[];
}

// ---------------------------------------------------------------------------
// Recommendations
// ---------------------------------------------------------------------------

export interface SourceRef {
  readonly agent: string;
  readonly item_index: number | null;
  readonly description: string;
}

export interface Recommendation {
  readonly title: string;
  readonly detail: string;
  readonly priority: Priority;
  readonly sources: readonly SourceRef[];
  readonly category: RecommendationCategory;
}

export interface RecommendationOutput {
  readonly schema_version: "1.1";
  readonly recommendations: readonly Recommendation[];
  readonly total: number;
}

// ---------------------------------------------------------------------------
// Agent errors
// ---------------------------------------------------------------------------

export interface AgentError {
  readonly agent: string;
  readonly message: string;
  readonly retries: number;
}

// ---------------------------------------------------------------------------
// Top-level intelligence result (POST /meetings/{id}/intelligence)
// ---------------------------------------------------------------------------

export interface MeetingIntelligenceResult {
  readonly schema_version: "1.0" | "1.1";
  readonly meeting_id: number;
  readonly summary: SummarizerOutput | null;
  readonly action_items: ActionItemOutput | null;
  readonly decisions: DecisionOutput | null;
  readonly risks: RiskOutput | null;
  readonly qa: unknown | null;
  readonly follow_up: unknown | null;
  readonly insights: InsightsOutput | null;
  readonly recommendations: RecommendationOutput | null;
  readonly speaker_insights: SpeakerInsightsOutput | null;
  readonly timeline: TimelineOutput | null;
  readonly capabilities_run: readonly AgentCapability[];
  readonly errors: readonly AgentError[];
  readonly partial: boolean;
}

// ---------------------------------------------------------------------------
// Pipeline result (GET /meetings/{id}/result)
// ---------------------------------------------------------------------------

export interface SpeakerParagraph {
  readonly speaker: string | null;
  readonly paragraph?: string;
  readonly text?: string;
  readonly start_seconds?: number | null;
  readonly start_time?: number | null;
  readonly end_seconds?: number | null;
  readonly end_time?: number | null;
}

export interface OcrFrame {
  readonly id: number;
  readonly meeting_id: number;
  readonly frame_timestamp: number | null;
  readonly text: string;
  readonly confidence: number | null;
  readonly created_at: string;
}

export interface MeetingPipelineResult {
  readonly meeting_id: number;
  readonly status: MeetingStatus;
  readonly language: string | null;
  readonly duration: number | null;
  readonly raw_transcript: string | null;
  readonly transcript: string | null;
  readonly speaker_transcript: readonly SpeakerParagraph[] | null;
  readonly ocr_results: readonly OcrFrame[];
}

// ---------------------------------------------------------------------------
// Derived UI helpers
// ---------------------------------------------------------------------------

/** Normalised stat used by IntelligenceOverview cards. */
export interface OverviewStat {
  readonly id: string;
  readonly label: string;
  readonly value: number | string;
  readonly subtitle?: string;
  readonly icon: string; // Lucide icon name — resolved in component
}

/** Priority → Tailwind colour token map used across components. */
export const PRIORITY_STYLES: Readonly<Record<Priority, string>> = {
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-blue-50 text-blue-700 border-blue-200",
} as const;

/** Extended priority with "critical" for recommendations. */
export type ExtendedPriority = Priority | "critical";

export const EXTENDED_PRIORITY_STYLES: Readonly<Record<ExtendedPriority, string>> = {
  critical: "bg-red-50 text-red-700 border-red-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-blue-50 text-blue-700 border-blue-200",
} as const;

export const SEVERITY_STYLES: Readonly<Record<Severity, string>> = {
  critical: "bg-red-50 text-red-700 border-red-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-emerald-50 text-emerald-700 border-emerald-200",
} as const;

/** Format seconds → mm:ss or hh:mm:ss */
export function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Format seconds → human-readable duration string */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
