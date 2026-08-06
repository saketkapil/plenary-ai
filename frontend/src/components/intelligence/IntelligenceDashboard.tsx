/**
 * components/intelligence/IntelligenceDashboard.tsx
 *
 * Container component — the single orchestration layer for the Meeting
 * Intelligence module. Owns all data fetching via hooks, derives props,
 * and distributes typed data to presentation components.
 *
 * Responsibilities:
 *   - Call useMeetingSummary and useMeetingResult hooks
 *   - Derive computed values (word count, speaker count, etc.)
 *   - Render the page header
 *   - Compose all presentation components in the specified order
 *   - Never contain presentation logic beyond section layout
 *
 * Layout order (per spec):
 *   1. Page Header
 *   2. Executive Brief
 *   3. Intelligence Overview Cards
 *   4. Meeting Summary
 *   5. Smart Recommendations
 *   6. Risk Analysis
 *   7. Meeting Timeline
 *   8. Meeting Metadata
 */

"use client";

import React, { useCallback } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  RefreshCw,
  Brain,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
} from "lucide-react";

import { useMeetingSummary } from "@/hooks/useMeetingSummary";
import { useMeetingResult } from "@/hooks/useMeetingResult";

import ExecutiveBrief from "@/components/intelligence/ExecutiveBrief";
import IntelligenceOverview from "@/components/intelligence/IntelligenceOverview";
import SummaryCard from "@/components/intelligence/SummaryCard";
import RecommendationCard from "@/components/intelligence/RecommendationCard";
import RiskCard from "@/components/intelligence/RiskCard";
import MeetingTimeline from "@/components/intelligence/MeetingTimeline";
import MeetingMetadata from "@/components/intelligence/MeetingMetadata";

import type { MeetingStatus } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface IntelligenceDashboardProps {
  /** The meeting ID to load intelligence for. */
  readonly meetingId: number;
}

// ---------------------------------------------------------------------------
// Page header status badge
// ---------------------------------------------------------------------------

interface StatusBadgeProps {
  readonly status: MeetingStatus | string;
}

function StatusBadge({ status }: StatusBadgeProps) {
  const config = ((): {
    label: string;
    className: string;
    icon: React.ReactNode;
  } => {
    switch (status) {
      case "embedding_complete":
      case "summary_ready":
        return {
          label: "Analysis Complete",
          className: "bg-emerald-50 text-emerald-700 border-emerald-200",
          icon: <CheckCircle2 className="h-3 w-3" />,
        };
      case "processing":
      case "transcribed":
      case "diarized":
      case "ocr_complete":
        return {
          label: "Processing",
          className: "bg-amber-50 text-amber-700 border-amber-200",
          icon: <Loader2 className="h-3 w-3 animate-spin" />,
        };
      case "failed":
        return {
          label: "Processing Failed",
          className: "bg-red-50 text-red-700 border-red-200",
          icon: <AlertCircle className="h-3 w-3" />,
        };
      case "completed":
        return {
          label: "Processed",
          className: "bg-blue-50 text-blue-700 border-blue-200",
          icon: <CheckCircle2 className="h-3 w-3" />,
        };
      default:
        return {
          label: status.replace(/_/g, " "),
          className: "bg-slate-50 text-slate-600 border-slate-200",
          icon: <Clock className="h-3 w-3" />,
        };
    }
  })();

  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
        config.className
      )}
    >
      {config.icon}
      {config.label}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Page header
// ---------------------------------------------------------------------------

interface PageHeaderProps {
  readonly title: string;
  readonly status: MeetingStatus | string;
  readonly lastUpdated: string | null;
  readonly isLoading: boolean;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}

function PageHeader({
  title,
  status,
  lastUpdated,
  isLoading,
  isRefreshing,
  onRefresh,
}: PageHeaderProps) {
  const formatLastUpdated = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      {/* Left: title + badges */}
      <div className="flex flex-col gap-2 min-w-0">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600"
            aria-hidden="true"
          >
            <Brain className="h-4 w-4 text-white" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-72" />
          ) : (
            <h1 className="text-2xl font-bold text-slate-900 leading-tight truncate">
              {title}
            </h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-10">
          {isLoading ? (
            <>
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-4 w-32" />
            </>
          ) : (
            <>
              <StatusBadge status={status} />
              {lastUpdated && (
                <span className="text-xs text-slate-400">
                  Updated {formatLastUpdated(lastUpdated)}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right: refresh button */}
      <Button
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isRefreshing || isLoading}
        className={cn(
          "shrink-0 gap-2 self-start border-slate-200 text-slate-600",
          "hover:bg-slate-50 hover:border-slate-300 hover:text-slate-800",
          "transition-colors"
        )}
        aria-label={isRefreshing ? "Refreshing intelligence data" : "Refresh intelligence data"}
      >
        <RefreshCw
          className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
          aria-hidden="true"
        />
        {isRefreshing ? "Refreshing…" : "Refresh"}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section wrapper — consistent spacing + label
// ---------------------------------------------------------------------------

interface SectionProps {
  readonly children: React.ReactNode;
  readonly className?: string;
}

function Section({ children, className }: SectionProps) {
  return (
    <section className={cn("flex flex-col gap-0", className)}>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Derive word count from transcript text
// ---------------------------------------------------------------------------

function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// ---------------------------------------------------------------------------
// Container component
// ---------------------------------------------------------------------------

/**
 * IntelligenceDashboard
 *
 * The single container for the Meeting Intelligence module.
 * Coordinates data fetching via useMeetingSummary and useMeetingResult,
 * then distributes typed props to all child presentation components.
 *
 * This component owns:
 *   - Data fetching lifecycle
 *   - Prop derivation
 *   - Section layout
 *
 * This component does NOT own:
 *   - Any rendering beyond layout scaffolding
 *   - Business logic
 *   - Direct API calls
 */
export default function IntelligenceDashboard({
  meetingId,
}: IntelligenceDashboardProps) {
  // ── Data fetching ────────────────────────────────────────────────────────
  const {
    data: intelligence,
    isLoading: intelligenceLoading,
    isFetching: intelligenceFetching,
    isError: intelligenceError,
    errorMessage: intelligenceErrorMessage,
    refetch: refetchIntelligence,
  } = useMeetingSummary(meetingId);

  const {
    data: result,
    isLoading: resultLoading,
  } = useMeetingResult(meetingId);

  // ── Combined loading / refresh states ────────────────────────────────────
  const isAnyLoading = intelligenceLoading || resultLoading;
  const isRefreshing = intelligenceFetching && !intelligenceLoading;

  const handleRefresh = useCallback(() => {
    refetchIntelligence();
  }, [refetchIntelligence]);

  // ── Derived values ────────────────────────────────────────────────────────
  const summary = intelligence?.summary ?? null;
  const actionItems = intelligence?.action_items ?? null;
  const decisions = intelligence?.decisions ?? null;
  const risks = intelligence?.risks ?? null;
  const recommendations = intelligence?.recommendations ?? null;
  const timeline = intelligence?.timeline ?? null;
  const speakerInsights = intelligence?.speaker_insights ?? null;

  const speakerCount = speakerInsights?.total_speakers ?? 0;
  const transcriptWordCount = countWords(result?.transcript);
  const actionItemCount = actionItems?.total ?? 0;
  const decisionCount = decisions?.total ?? 0;
  const riskCount = risks?.total ?? 0;

  // Questions come from QA results in intelligence result
  // Fallback to 0 if QA is not available (not currently generated)
  const questionCount = intelligence?.qa && typeof intelligence.qa === 'object' && 'total' in intelligence.qa 
    ? (intelligence.qa as Record<string, unknown>).total as number
    : 0;

  // Model used — from summarizer output (executive brief was generated by it)
  // Note: not currently populated from API response

  // Meeting metadata from result
  const meetingStatus = (result?.status ?? "completed") as MeetingStatus;
  const meetingTitle = isAnyLoading
    ? ""
    : `Meeting #${meetingId}`;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-8">

        {/* ── 1. Page Header ─────────────────────────────────────────────── */}
        <PageHeader
          title={meetingTitle || `Meeting Intelligence`}
          status={meetingStatus}
          lastUpdated={result ? new Date().toISOString() : null}
          isLoading={isAnyLoading}
          isRefreshing={isRefreshing}
          onRefresh={handleRefresh}
        />

        <Separator className="bg-slate-100" />

        {/* ── 2. Executive Brief ─────────────────────────────────────────── */}
        <Section>
          <ExecutiveBrief
            brief={summary?.executive_brief ?? null}
            generatedAt={null}
            modelUsed={null}
            isLoading={intelligenceLoading}
            errorMessage={intelligenceError ? intelligenceErrorMessage : null}
            onRefresh={handleRefresh}
            isRefreshing={isRefreshing}
          />
        </Section>

        {/* ── 3. Intelligence Overview ────────────────────────────────────── */}
        <Section>
          <IntelligenceOverview
            speakers={speakerCount}
            transcriptWords={transcriptWordCount}
            actionItems={actionItemCount}
            decisions={decisionCount}
            risks={riskCount}
            questions={questionCount}
            isLoading={isAnyLoading}
          />
        </Section>

        {/* ── 4. Meeting Summary ──────────────────────────────────────────── */}
        <Section>
          <SummaryCard
            executiveSummary={summary?.executive_summary ?? ""}
            detailedSummary={summary?.detailed_summary ?? ""}
            keyHighlights={summary?.key_highlights ?? []}
            topicSummaries={summary?.topic_summaries ?? []}
            isLoading={intelligenceLoading}
            errorMessage={intelligenceError ? intelligenceErrorMessage : null}
          />
        </Section>

        {/* ── 5. Smart Recommendations ────────────────────────────────────── */}
        <Section>
          <RecommendationCard
            recommendations={recommendations?.recommendations ?? []}
            isLoading={intelligenceLoading}
            errorMessage={intelligenceError ? intelligenceErrorMessage : null}
          />
        </Section>

        {/* ── 6. Risk Analysis ────────────────────────────────────────────── */}
        <Section>
          <RiskCard
            risks={risks?.risks ?? []}
            criticalCount={risks?.critical_count ?? 0}
            isLoading={intelligenceLoading}
            errorMessage={intelligenceError ? intelligenceErrorMessage : null}
          />
        </Section>

        {/* ── 7. Meeting Timeline ─────────────────────────────────────────── */}
        <Section>
          <MeetingTimeline
            events={timeline?.events ?? []}
            isLoading={intelligenceLoading}
            errorMessage={intelligenceError ? intelligenceErrorMessage : null}
          />
        </Section>

        {/* ── 8. Meeting Metadata ─────────────────────────────────────────── */}
        <Section>
          <MeetingMetadata
            meetingId={meetingId}
            title={`Meeting #${meetingId}`}
            ownerId={0}
            language={result?.language ?? null}
            duration={result?.duration ?? null}
            status={meetingStatus}
            uploadedAt={new Date().toISOString()}
            processingCompletedAt={null}
            modelUsed={undefined}
            isLoading={resultLoading}
          />
        </Section>

      </div>
    </div>
  );
}
