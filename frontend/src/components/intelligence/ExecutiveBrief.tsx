/**
 * components/intelligence/ExecutiveBrief.tsx
 *
 * Displays the AI-generated executive brief prominently at the top of the
 * intelligence dashboard. Designed to communicate critical meeting outcomes
 * at a glance — decisions made, blockers, and immediate next steps.
 *
 * Features:
 *   - Premium card with visual prominence
 *   - Copy to clipboard
 *   - Refresh (triggers React Query refetch via callback)
 *   - Generated timestamp + model used
 *   - Loading skeleton, error state, empty state
 *
 * Presentation-only: no hooks, no API calls.
 */

"use client";

import React, { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sparkles,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  FileX,
  Cpu,
  Clock,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ExecutiveBriefProps {
  /** The AI-generated executive brief text. Null triggers empty state. */
  readonly brief: string | null;
  /** ISO timestamp of when the brief was generated. */
  readonly generatedAt?: string | null;
  /** AI model used to generate the brief (e.g. "llama-3.1-70b-versatile"). */
  readonly modelUsed?: string | null;
  /** True while intelligence data is loading. */
  readonly isLoading?: boolean;
  /** Non-null triggers error state with retry. */
  readonly errorMessage?: string | null;
  /** Called when the user clicks the Refresh button. */
  readonly onRefresh?: () => void;
  /** True while a refresh is in-flight (spins the refresh icon). */
  readonly isRefreshing?: boolean;
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function ExecutiveBriefSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Top accent bar */}
      <div className="h-0.5 w-full bg-gradient-to-r from-indigo-500 via-blue-500 to-indigo-400" />

      <CardHeader className="pb-3 pt-5 px-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded" />
            <Skeleton className="h-5 w-32" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-6 pb-6">
        {/* Brief text skeleton — 3 lines of varying width */}
        <div className="space-y-2.5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-[92%]" />
          <Skeleton className="h-4 w-[78%]" />
        </div>

        {/* Footer skeleton */}
        <div className="mt-5 flex items-center gap-4 pt-4 border-t border-slate-100">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3 w-20" />
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Error state
// ---------------------------------------------------------------------------

interface ErrorStateProps {
  readonly message: string;
  readonly onRetry?: () => void;
  readonly isRetrying?: boolean;
}

function ErrorState({ message, onRetry, isRetrying }: ErrorStateProps) {
  return (
    <Card className="rounded-xl border border-red-100 bg-red-50/50 shadow-sm overflow-hidden">
      <div className="h-0.5 w-full bg-red-300" />
      <CardContent className="px-6 py-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100">
            <AlertCircle className="h-5 w-5 text-red-500" />
          </div>
          <div>
            <p className="text-sm font-semibold text-red-700">
              Failed to load executive brief
            </p>
            <p className="mt-1 text-xs text-red-500 max-w-sm">
              {typeof message === "string" ? message : "An unexpected error occurred."}
            </p>
          </div>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              disabled={isRetrying}
              className="mt-1 border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300"
              aria-label="Retry loading executive brief"
            >
              <RefreshCw
                className={cn("mr-2 h-3.5 w-3.5", isRetrying && "animate-spin")}
              />
              {isRetrying ? "Retrying…" : "Try again"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="h-0.5 w-full bg-slate-200" />
      <CardContent className="px-6 py-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
            <FileX className="h-5 w-5 text-slate-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-600">
              No executive brief available
            </p>
            <p className="mt-1 text-xs text-slate-400 max-w-sm">
              The AI did not generate an executive brief for this meeting.
              This may occur for very short or incomplete transcripts.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Timestamp formatter
// ---------------------------------------------------------------------------

function formatGeneratedAt(isoString: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * ExecutiveBrief
 *
 * Premium card displaying the AI-generated decision-maker brief.
 * Visually distinguished by an indigo accent bar and Sparkles icon.
 * Supports copy-to-clipboard, manual refresh, loading, error, and empty states.
 */
export default function ExecutiveBrief({
  brief,
  generatedAt,
  modelUsed,
  isLoading = false,
  errorMessage = null,
  onRefresh,
  isRefreshing = false,
}: ExecutiveBriefProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!brief) return;
    try {
      await navigator.clipboard.writeText(brief);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — silently ignore
    }
  }, [brief]);

  // ── Loading ────────────────────────────────────────────────────────────
  if (isLoading) {
    return <ExecutiveBriefSkeleton />;
  }

  // ── Error ──────────────────────────────────────────────────────────────
  if (errorMessage) {
    return (
      <ErrorState
        message={errorMessage}
        onRetry={onRefresh}
        isRetrying={isRefreshing}
      />
    );
  }

  // ── Empty ──────────────────────────────────────────────────────────────
  if (!brief || brief.trim() === "") {
    return <EmptyState />;
  }

  // ── Success ────────────────────────────────────────────────────────────
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Indigo accent bar — visually separates this as the primary section */}
      <div className="h-0.5 w-full bg-gradient-to-r from-indigo-500 via-blue-500 to-indigo-400" />

      <CardHeader className="pb-3 pt-5 px-6">
        <div className="flex items-start justify-between gap-4">
          {/* Title */}
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50"
              aria-hidden="true"
            >
              <Sparkles className="h-4 w-4 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 leading-tight">
                Executive Brief
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                AI-generated decision summary
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            {/* Copy button */}
            <Button
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              className={cn(
                "h-8 w-8 rounded-lg text-slate-400 transition-colors",
                "hover:bg-slate-100 hover:text-slate-600",
                copied && "text-emerald-600 hover:text-emerald-600"
              )}
              aria-label={copied ? "Copied to clipboard" : "Copy executive brief"}
              title={copied ? "Copied!" : "Copy to clipboard"}
            >
              {copied ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>

            {/* Refresh button */}
            {onRefresh && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onRefresh}
                disabled={isRefreshing}
                className={cn(
                  "h-8 w-8 rounded-lg text-slate-400 transition-colors",
                  "hover:bg-slate-100 hover:text-slate-600",
                  isRefreshing && "cursor-not-allowed opacity-60"
                )}
                aria-label={isRefreshing ? "Refreshing executive brief" : "Refresh executive brief"}
                title="Refresh"
              >
                <RefreshCw
                  className={cn(
                    "h-4 w-4",
                    isRefreshing && "animate-spin"
                  )}
                />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-6 pb-6">
        {/* Brief text */}
        <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
          {brief}
        </p>

        {/* Footer metadata */}
        {(generatedAt || modelUsed) && (
          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4">
            {generatedAt && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>Generated {formatGeneratedAt(generatedAt)}</span>
              </div>
            )}
            {modelUsed && (
              <div className="flex items-center gap-1.5">
                <Cpu className="h-3 w-3 text-slate-400" aria-hidden="true" />
                <Badge
                  variant="outline"
                  className="text-xs font-normal text-slate-500 border-slate-200 bg-slate-50 px-2 py-0"
                >
                  {modelUsed}
                </Badge>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
