/**
 * types/recommendations.ts
 *
 * UI-layer types for Module 8 — Recommendations.
 *
 * All recommendation and risk data comes from
 * POST /meetings/{id}/intelligence → MeetingIntelligenceResult.
 * No new backend endpoints needed.
 *
 * Re-exports base types from intelligence.ts rather than duplicating them.
 */

import type {
  Recommendation,
  RecommendationOutput,
  RecommendationCategory,
  RiskItem,
  RiskOutput,
  RiskType,
  Severity,
  Priority,
  SummarizerOutput,
  InsightsOutput,
  ActionItemOutput,
  MeetingEffectiveness,
} from "@/types/intelligence";

export type {
  Recommendation,
  RecommendationOutput,
  RecommendationCategory,
  RiskItem,
  RiskOutput,
  RiskType,
  Severity,
  Priority,
  SummarizerOutput,
  InsightsOutput,
  ActionItemOutput,
  MeetingEffectiveness,
};

// ---------------------------------------------------------------------------
// Meeting Score — derived from intelligence data
// ---------------------------------------------------------------------------

export interface MeetingScore {
  /** 0-100 composite score */
  readonly overall: number;
  /** Derived from participation_balance */
  readonly participation: number;
  /** Derived from action_items completeness and count */
  readonly productivity: number;
  /** Derived from decisions total */
  readonly decision_quality: number;
  /** Derived from risks critical_count (inverted) */
  readonly risk_score: number;
  /** Derived from action items total vs completed */
  readonly completion: number;
  /** Label for overall: "Excellent" | "Good" | "Fair" | "Needs Improvement" */
  readonly overall_label: string;
  /** Hex colour for the gauge ring */
  readonly overall_color: string;
}

// ---------------------------------------------------------------------------
// Follow-up item — a richer union of action items + suggested follow-ups
// ---------------------------------------------------------------------------

export interface FollowUpItem {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly owner: string | null;
  readonly deadline: string | null;
  readonly priority: Priority;
  readonly category: "action" | "email" | "agenda" | "follow_up";
  /** Source: "action_items" | "recommendations" | "risks" */
  readonly source: string;
}

// ---------------------------------------------------------------------------
// Filter state
// ---------------------------------------------------------------------------

export type RecommendationSortKey =
  | "priority"
  | "category"
  | "alphabetical";

export interface RecommendationFilterState {
  readonly priority: Priority | "all";
  readonly category: RecommendationCategory | "all";
  readonly sort: RecommendationSortKey;
}

// ---------------------------------------------------------------------------
// Hook return
// ---------------------------------------------------------------------------

export interface UseRecommendationsReturn {
  readonly recommendations: readonly Recommendation[];
  readonly filteredRecommendations: readonly Recommendation[];
  readonly risks: readonly RiskItem[];
  readonly meetingScore: MeetingScore | undefined;
  readonly followUps: readonly FollowUpItem[];
  readonly filters: RecommendationFilterState;
  readonly setFilters: (patch: Partial<RecommendationFilterState>) => void;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage: string | null;
  readonly refetch: () => void;
  readonly meetingTitle: string;
  readonly criticalRiskCount: number;
  readonly totalRecommendations: number;
}

// ---------------------------------------------------------------------------
// Score helpers
// ---------------------------------------------------------------------------

export function computeMeetingScore(
  effectiveness: MeetingEffectiveness | null | undefined,
  participationBalance: string | null | undefined,
  decisionsTotal: number,
  risksTotal: number,
  criticalRisks: number,
  actionItemsTotal: number
): MeetingScore {
  // Participation
  const participationMap: Record<string, number> = {
    balanced: 90,
    unbalanced: 55,
    dominated: 30,
  };
  const participation = participationMap[participationBalance ?? "balanced"] ?? 70;

  // Decision quality: more decisions → better (capped at 100)
  const decision_quality = Math.min(100, 50 + decisionsTotal * 10);

  // Risk score: 100 = no risks, drops by severity
  const risk_score = Math.max(0, 100 - criticalRisks * 20 - (risksTotal - criticalRisks) * 5);

  // Productivity: based on action items
  const productivity = Math.min(100, 40 + actionItemsTotal * 6);

  // Completion: placeholder (no DB status on AI action items)
  const completion = 60;

  // Overall: weighted average
  const effectivenessScore =
    { high: 90, medium: 60, low: 30 }[effectiveness ?? "medium"] ?? 60;

  const overall = Math.round(
    effectivenessScore * 0.3 +
    participation * 0.2 +
    decision_quality * 0.15 +
    risk_score * 0.2 +
    productivity * 0.15
  );

  const overall_label =
    overall >= 80 ? "Excellent" :
    overall >= 65 ? "Good" :
    overall >= 45 ? "Fair" :
    "Needs Improvement";

  const overall_color =
    overall >= 80 ? "#10b981" :
    overall >= 65 ? "#6366f1" :
    overall >= 45 ? "#f59e0b" :
    "#ef4444";

  return {
    overall,
    participation,
    productivity,
    decision_quality,
    risk_score,
    completion,
    overall_label,
    overall_color,
  };
}
