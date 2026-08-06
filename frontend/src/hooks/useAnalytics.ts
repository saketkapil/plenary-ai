/**
 * hooks/useAnalytics.ts
 *
 * Central data hook for the Analytics Dashboard module (Module 10).
 * Assembles all KPIs, chart data, and metrics from intelligence + result.
 */

"use client";

import { useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMeetingAnalytics } from "@/services/analytics.service";
import {
  CHART_COLORS,
  RISK_SEVERITY_COLORS,
} from "@/types/analytics";
import type {
  AnalyticsSurface,
  AnalyticsKPIs,
  SentimentDataPoint,
  RiskDistributionItem,
  TimelineActivityItem,
  ProcessingMetrics,
  AIQualityMetrics,
  UseAnalyticsReturn,
} from "@/types/analytics";
import type { TimelineEventType } from "@/types/intelligence";

export const analyticsKeys = {
  all: ["analytics"] as const,
  byId: (id: number) => [...analyticsKeys.all, id] as const,
} as const;

export function useAnalytics(meetingId: number, enabled = true): UseAnalyticsReturn {
  const query = useQuery({
    queryKey: analyticsKeys.byId(meetingId),
    queryFn: () => getMeetingAnalytics(meetingId),
    enabled: enabled && meetingId > 0,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 2000,
  });

  const surface: AnalyticsSurface | undefined = useMemo(() => {
    if (!query.data) return undefined;
    const { intelligence, result, title } = query.data;

    // ── KPIs ────────────────────────────────────────────────────────────────
    const me = intelligence.insights?.meeting_effectiveness ?? null;
    const totalCaps = intelligence.capabilities_run.length || 1;
    const errCount = intelligence.errors.length;
    const aiConf = Math.max(0, Math.round(((totalCaps - errCount) / totalCaps) * 100));

    // Participation score: balanced→90, unbalanced→60, dominated→35
    const balanceScore: Record<string, number> = { balanced: 90, unbalanced: 60, dominated: 35 };
    const balance = intelligence.speaker_insights?.participation_balance ?? "balanced";
    const participationScore = balanceScore[balance] ?? 70;

    // Worst risk level
    const riskItems = intelligence.risks?.risks ?? [];
    const severityRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    const worstRisk = riskItems.reduce((best, r) =>
      (severityRank[r.severity] ?? 0) > (severityRank[best] ?? 0) ? r.severity : best,
      riskItems[0]?.severity ?? "low"
    );

    const kpis: AnalyticsKPIs = {
      meeting_effectiveness: me,
      participation_score: participationScore,
      risk_level: worstRisk,
      ai_confidence: aiConf,
      decision_count: intelligence.decisions?.total ?? 0,
      action_count: intelligence.action_items?.total ?? 0,
      question_count: 0,
      recommendation_count: intelligence.recommendations?.total ?? 0,
      risk_count: intelligence.risks?.total ?? 0,
    };

    // ── Sentiment chart ──────────────────────────────────────────────────────
    const speakers = intelligence.speaker_insights?.speakers ?? [];
    const sentimentData: SentimentDataPoint[] = speakers.map((s) => ({
      label: s.speaker,
      positive:  s.sentiment === "positive" ? 100 : 0,
      neutral:   s.sentiment === "neutral"  ? 100 : 0,
      negative:  s.sentiment === "negative" ? 100 : 0,
      mixed:     s.sentiment === "mixed"    ? 100 : 0,
    }));
    // If no speakers, add overall sentiment
    if (sentimentData.length === 0 && intelligence.insights?.overall_sentiment) {
      const os = intelligence.insights.overall_sentiment;
      sentimentData.push({
        label: "Overall",
        positive:  os === "positive" ? 100 : 0,
        neutral:   os === "neutral"  ? 100 : 0,
        negative:  os === "negative" ? 100 : 0,
        mixed:     os === "mixed"    ? 100 : 0,
      });
    }

    // ── Risk distribution ────────────────────────────────────────────────────
    const riskBySeverity: Record<string, number> = {};
    for (const r of riskItems) {
      riskBySeverity[r.severity] = (riskBySeverity[r.severity] ?? 0) + 1;
    }
    const riskDistribution: RiskDistributionItem[] = Object.entries(riskBySeverity).map(
      ([name, value]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        value,
        color: RISK_SEVERITY_COLORS[name] ?? CHART_COLORS.slate,
      })
    );

    // ── Timeline activity ────────────────────────────────────────────────────
    const typeColors: Record<TimelineEventType, string> = {
      decision:         CHART_COLORS.amber,
      action_assigned:  CHART_COLORS.emerald,
      risk_raised:      CHART_COLORS.rose,
      topic_transition: CHART_COLORS.sky,
      key_moment:       CHART_COLORS.indigo,
    };
    const typeLabels: Record<TimelineEventType, string> = {
      decision:         "Decisions",
      action_assigned:  "Actions",
      risk_raised:      "Risks",
      topic_transition: "Topic Changes",
      key_moment:       "Key Moments",
    };
    const evtCounts: Partial<Record<TimelineEventType, number>> = {};
    for (const e of (intelligence.timeline?.events ?? [])) {
      evtCounts[e.event_type] = (evtCounts[e.event_type] ?? 0) + 1;
    }
    const timelineActivity: TimelineActivityItem[] = (Object.keys(evtCounts) as TimelineEventType[]).map(
      (t) => ({ name: typeLabels[t], count: evtCounts[t]!, color: typeColors[t] })
    );

    // ── Processing metrics ───────────────────────────────────────────────────
    const processing: ProcessingMetrics = {
      language: result.language,
      duration_seconds: result.duration,
      status: result.status,
      transcript_length: result.transcript?.length ?? 0,
      chunk_count: 0,
      capabilities_run: intelligence.capabilities_run as string[],
      errors_count: errCount,
      partial: intelligence.partial,
    };

    // ── AI Quality ───────────────────────────────────────────────────────────
    const aiQuality: AIQualityMetrics = {
      ai_confidence: aiConf,
      capabilities_run: intelligence.capabilities_run as string[],
      errors_count: errCount,
      partial: intelligence.partial,
      total_decisions: intelligence.decisions?.total ?? 0,
      total_actions:   intelligence.action_items?.total ?? 0,
      total_risks:     intelligence.risks?.total ?? 0,
      total_recommendations: intelligence.recommendations?.total ?? 0,
      dominant_speaker: intelligence.speaker_insights?.dominant_speaker ?? null,
      overall_sentiment: intelligence.insights?.overall_sentiment ?? null,
    };

    return {
      kpis,
      sentimentData,
      riskDistribution,
      timelineActivity,
      processing,
      aiQuality,
      meetingTitle: title,
      meetingDuration: result.duration,
    };
  }, [query.data]);

  const refetch = useCallback(() => void query.refetch(), [query]);

  return {
    surface,
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage: query.error?.message ?? null,
    refetch,
    meetingTitle: query.data?.title ?? `Meeting #${meetingId}`,
  };
}

// Effectiveness → score helper (used in component)
const effectivenessMap: Record<string, number> = { high: 85, medium: 55, low: 25 };
export { effectivenessMap };
