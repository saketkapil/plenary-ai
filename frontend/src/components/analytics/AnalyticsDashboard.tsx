/**
 * components/analytics/AnalyticsDashboard.tsx
 * Root container for Module 10 — Analytics Dashboard.
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { RefreshCw, BarChart3, Brain } from "lucide-react";
import { useAnalytics } from "@/hooks/useAnalytics";
import AnalyticsCards from "./AnalyticsCards";
import AnalyticsCharts from "./AnalyticsCharts";
import ProcessingMetrics from "./ProcessingMetrics";
import AIQualityCard from "./AIQualityCard";

export interface AnalyticsDashboardProps {
  readonly meetingId: number;
}

function ErrorState({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 rounded-xl border border-red-100 bg-white px-6 py-16 text-center shadow-sm">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
        <BarChart3 className="h-7 w-7 text-red-400" aria-hidden="true" />
      </div>
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold text-slate-800">Failed to load analytics</h3>
        {message && <p className="text-sm text-slate-500">{message}</p>}
      </div>
      <Button variant="outline" size="sm" onClick={onRetry} className="border-red-200 text-red-600 hover:bg-red-50">
        <RefreshCw className="mr-2 h-3.5 w-3.5" />Try again
      </Button>
    </div>
  );
}

export default function AnalyticsDashboard({ meetingId }: AnalyticsDashboardProps) {
  const { surface, isLoading, isError, errorMessage, refetch, meetingTitle } = useAnalytics(meetingId);

  if (isError) return (
    <div className="w-full max-w-[1400px] mx-auto px-4 py-12 sm:px-6 lg:px-8">
      <ErrorState message={errorMessage} onRetry={refetch} />
    </div>
  );

  return (
    <main className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8" aria-label="Analytics Dashboard">
      <div className="flex flex-col gap-8">

        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
                <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              {isLoading
                ? <Skeleton className="h-8 w-56" />
                : <h1 className="text-2xl font-bold text-slate-900 leading-tight truncate">Analytics Dashboard</h1>
              }
            </div>
            <div className="pl-10 flex flex-wrap items-center gap-2">
              {isLoading ? <Skeleton className="h-5 w-40 rounded-full" /> : (
                <>
                  <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 text-xs text-slate-500">
                    <Brain className="mr-1 h-3 w-3" aria-hidden="true" />
                    {meetingTitle}
                  </Badge>
                  {surface && (
                    <span className="text-xs text-slate-400">
                      {surface.processing.capabilities_run.length} capabilities run
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={refetch} disabled={isLoading}
            className={cn("shrink-0 self-start gap-2 border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300")}>
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            Refresh
          </Button>
        </div>

        <Separator className="bg-slate-100" />

        {/* KPI Cards */}
        <AnalyticsCards kpis={surface?.kpis} isLoading={isLoading} />

        {/* Charts */}
        <AnalyticsCharts
          sentimentData={surface?.sentimentData ?? []}
          riskDistribution={surface?.riskDistribution ?? []}
          timelineActivity={surface?.timelineActivity ?? []}
          kpis={surface?.kpis}
          isLoading={isLoading}
        />

        {/* Bottom row: Processing + AI Quality */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ProcessingMetrics metrics={surface?.processing} isLoading={isLoading} />
          <AIQualityCard metrics={surface?.aiQuality} isLoading={isLoading} />
        </div>

      </div>
    </main>
  );
}
