/**
 * types/analytics.ts
 *
 * UI-layer types for the Analytics Dashboard module (Module 10).
 * All data comes from POST /meetings/{id}/intelligence +
 * GET /meetings/{id}/result — no new backend endpoints.
 */

import type {
  MeetingIntelligenceResult,
  MeetingPipelineResult,
  Sentiment,
  MeetingEffectiveness,
} from "@/types/intelligence";

export type { MeetingIntelligenceResult, MeetingPipelineResult, Sentiment, MeetingEffectiveness };

// ---------------------------------------------------------------------------
// Derived KPI surface
// ---------------------------------------------------------------------------

export interface AnalyticsKPIs {
  /** "high" | "medium" | "low" from InsightsOutput */
  readonly meeting_effectiveness: MeetingEffectiveness | null;
  /** 0–100 derived from participation balance + speaker count */
  readonly participation_score: number;
  /** "critical" | "high" | "medium" | "low" — from worst risk severity */
  readonly risk_level: string;
  /** 0–100 — proxy: 100 - (errors.length / capabilities_run.length) * 100 */
  readonly ai_confidence: number;
  readonly decision_count: number;
  readonly action_count: number;
  readonly question_count: number;
  readonly recommendation_count: number;
  /** Number of risk items */
  readonly risk_count: number;
}

// ---------------------------------------------------------------------------
// Sentiment chart point
// ---------------------------------------------------------------------------

export interface SentimentDataPoint {
  readonly label: string;
  readonly positive: number;
  readonly neutral: number;
  readonly negative: number;
  readonly mixed: number;
}

// ---------------------------------------------------------------------------
// Risk distribution
// ---------------------------------------------------------------------------

export interface RiskDistributionItem {
  readonly name: string;
  readonly value: number;
  readonly color: string;
}

// ---------------------------------------------------------------------------
// Timeline activity (events by type)
// ---------------------------------------------------------------------------

export interface TimelineActivityItem {
  readonly name: string;
  readonly count: number;
  readonly color: string;
}

// ---------------------------------------------------------------------------
// Processing metrics
// ---------------------------------------------------------------------------

export interface ProcessingMetrics {
  readonly language: string | null;
  readonly duration_seconds: number | null;
  readonly status: string;
  readonly transcript_length: number;
  readonly chunk_count: number;
  readonly capabilities_run: readonly string[];
  readonly errors_count: number;
  readonly partial: boolean;
}

// ---------------------------------------------------------------------------
// AI Quality card
// ---------------------------------------------------------------------------

export interface AIQualityMetrics {
  readonly ai_confidence: number;
  readonly capabilities_run: readonly string[];
  readonly errors_count: number;
  readonly partial: boolean;
  readonly total_decisions: number;
  readonly total_actions: number;
  readonly total_risks: number;
  readonly total_recommendations: number;
  readonly dominant_speaker: string | null;
  readonly overall_sentiment: Sentiment | null;
}

// ---------------------------------------------------------------------------
// Full analytics surface — assembled by hook
// ---------------------------------------------------------------------------

export interface AnalyticsSurface {
  readonly kpis: AnalyticsKPIs;
  readonly sentimentData: readonly SentimentDataPoint[];
  readonly riskDistribution: readonly RiskDistributionItem[];
  readonly timelineActivity: readonly TimelineActivityItem[];
  readonly processing: ProcessingMetrics;
  readonly aiQuality: AIQualityMetrics;
  readonly meetingTitle: string;
  readonly meetingDuration: number | null;
}

// ---------------------------------------------------------------------------
// Hook return
// ---------------------------------------------------------------------------

export interface UseAnalyticsReturn {
  readonly surface: AnalyticsSurface | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage: string | null;
  readonly refetch: () => void;
  readonly meetingTitle: string;
}

// ---------------------------------------------------------------------------
// Colour constants for charts
// ---------------------------------------------------------------------------

export const CHART_COLORS = {
  indigo:  "#6366f1",
  emerald: "#10b981",
  amber:   "#f59e0b",
  rose:    "#f43f5e",
  sky:     "#0ea5e9",
  violet:  "#8b5cf6",
  slate:   "#64748b",
  orange:  "#f97316",
} as const;

export const RISK_SEVERITY_COLORS: Readonly<Record<string, string>> = {
  critical: "#ef4444",
  high:     "#f97316",
  medium:   "#f59e0b",
  low:      "#10b981",
} as const;

export const EFFECTIVENESS_CONFIG: Readonly<Record<string, {
  label: string; color: string; score: number; badge: string;
}>> = {
  high:   { label: "High",   color: "#10b981", score: 85, badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  medium: { label: "Medium", color: "#f59e0b", score: 55, badge: "bg-amber-50 text-amber-700 border-amber-200" },
  low:    { label: "Low",    color: "#ef4444", score: 25, badge: "bg-red-50 text-red-700 border-red-200" },
} as const;
