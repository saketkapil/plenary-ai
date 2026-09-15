export interface TranscriptRef {
  chunk_id?: number | null;
  start_time?: number | null;
  end_time?: number | null;
  quote?: string | null;
}

export type AgentCapability =
  | "summarizer"
  | "action_item"
  | "decision"
  | "risk"
  | "qa"
  | "follow_up"
  | "insights"
  | "recommendations";

export interface SupervisorOutput {
  schema_version?: string;
  intent: string;
  capabilities: AgentCapability[];
  parallel?: boolean;
  reasoning?: string;
}

export interface TopicSummary {
  topic: string;
  summary: string;
}

export interface SummarizerOutput {
  schema_version?: string;
  executive_summary?: string;
  detailed_summary?: string;
  key_highlights?: string[];
  discussion_points?: string[];
  topic_summaries?: TopicSummary[];
  executive_brief?: string;
}

export interface ActionItem {
  task: string;
  assignee?: string | null;
  due_date?: string | null;
  priority?: "high" | "medium" | "low";
  context?: string | null;
  status?: "pending" | "in_progress" | "completed";
  reference?: TranscriptRef | null;
}

export interface ActionItemOutput {
  schema_version?: string;
  action_items: ActionItem[];
  total?: number;
}

export interface Decision {
  decision: string;
  rationale?: string | null;
  owner?: string | null;
  impact?: "high" | "medium" | "low";
  reference?: TranscriptRef | null;
}

export interface DecisionOutput {
  schema_version?: string;
  decisions: Decision[];
  total?: number;
}

export interface Risk {
  risk: string;
  severity?: "high" | "medium" | "low";
  mitigation?: string | null;
  owner?: string | null;
  reference?: TranscriptRef | null;
}

export interface RiskOutput {
  schema_version?: string;
  risks: Risk[];
  total?: number;
}

export interface QACitation {
  chunk_id?: number;
  quote?: string;
  start_time?: number;
  end_time?: number;
}

export interface QAOutput {
  schema_version?: string;
  answer: string;
  citations?: QACitation[];
  confidence?: number;
}

export interface ReminderSuggestion {
  text: string;
  due_date?: string | null;
}

export interface FollowUpOutput {
  schema_version?: string;
  meeting_minutes?: string;
  next_agenda?: string[];
  reminders?: ReminderSuggestion[];
}

export type TimelineEventType =
  | "topic_transition"
  | "decision"
  | "risk_raised"
  | "action_assigned"
  | "key_moment";

export interface TimelineEvent {
  timestamp: number;
  event_type: TimelineEventType;
  description: string;
  speaker?: string | null;
  reference?: TranscriptRef | null;
}

export interface TimelineOutput {
  schema_version?: string;
  events: TimelineEvent[];
  total?: number;
}

export interface SpeakerInsight {
  speaker: string;
  talk_time_seconds: number;
  talk_time_pct: number;
  word_count: number;
  chunk_count: number;
  key_points?: string[];
  action_items_owned?: string[];
  decisions_made?: string[];
  sentiment?: "positive" | "neutral" | "negative" | "mixed";
}

export interface SpeakerInsightsOutput {
  schema_version?: string;
  speakers: SpeakerInsight[];
  total_speakers?: number;
  dominant_speaker?: string | null;
  participation_balance?: "balanced" | "unbalanced" | "dominated";
}

export interface SentimentShift {
  timestamp?: number | null;
  from_tone: string;
  to_tone: string;
  trigger?: string | null;
}

export interface RecurringTopic {
  topic: string;
  occurrences: number;
  chunk_ids?: number[];
  significance?: "high" | "medium" | "low";
}

export interface InsightsOutput {
  schema_version?: string;
  overall_sentiment: "positive" | "neutral" | "negative" | "mixed";
  sentiment_shifts?: SentimentShift[];
  recurring_topics?: RecurringTopic[];
  participation_note?: string;
  meeting_effectiveness?: "high" | "medium" | "low";
  effectiveness_reason?: string;
  key_tensions?: string[];
}

export interface SourceRef {
  agent: string;
  item_index?: number | null;
  description: string;
}

export interface Recommendation {
  title: string;
  detail: string;
  priority: "high" | "medium" | "low";
  sources?: SourceRef[];
  category?: "process" | "ownership" | "risk_mitigation" | "communication" | "follow_up";
}

export interface RecommendationOutput {
  schema_version?: string;
  recommendations: Recommendation[];
  total?: number;
}

export interface AgentError {
  agent: string;
  message: string;
  retries?: number;
}

export interface MeetingIntelligenceResult {
  schema_version?: string;
  meeting_id: number;
  summary?: SummarizerOutput | null;
  action_items?: ActionItemOutput | null;
  decisions?: DecisionOutput | null;
  risks?: RiskOutput | null;
  qa?: QAOutput | null;
  follow_up?: FollowUpOutput | null;
  insights?: InsightsOutput | null;
  recommendations?: RecommendationOutput | null;
  speaker_insights?: SpeakerInsightsOutput | null;
  timeline?: TimelineOutput | null;
  capabilities_run?: AgentCapability[];
  errors?: AgentError[];
  partial?: boolean;
}

export interface SpeakerTranscriptSegment {
  speaker: string;
  start_time: number;
  end_time: number;
  text: string;
}

export interface OCRResultItem {
  page: number;
  text: string;
}

export interface MeetingPipelineResult {
  meeting_id: number;
  title: string;
  status: string;
  language?: string | null;
  duration?: number | null;
  raw_transcript?: string | null;
  transcript?: string | null;
  speaker_transcript?: SpeakerTranscriptSegment[] | null;
  ocr_results?: OCRResultItem[] | null;
}
