/**
 * components/speaker-insights/SpeakerInsightsDashboard.tsx
 * Root container for Module 6.
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { RefreshCw, Users, Search, X, ArrowUpDown } from "lucide-react";
import { useSpeakerInsights } from "@/hooks/useSpeakerInsights";
import SpeakerStatistics from "./SpeakerStatistics";
import SpeakerCharts from "./SpeakerCharts";
import SpeakerCard from "./SpeakerCard";
import SpeakerRanking from "./SpeakerRanking";
import type { SpeakerSortKey } from "@/types/speaker-insights";

export interface SpeakerInsightsDashboardProps {
  readonly meetingId: number;
}

const SORT_OPTIONS: { value: SpeakerSortKey; label: string }[] = [
  { value: "talk_time",    label: "Talk Time" },
  { value: "words",        label: "Word Count" },
  { value: "sentiment",    label: "Sentiment" },
  { value: "actions",      label: "Actions" },
  { value: "alphabetical", label: "A → Z" },
];

function EmptyState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50">
        <Users className="h-7 w-7 text-indigo-400" aria-hidden="true" />
      </div>
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold text-slate-800">No speaker data</h3>
        <p className="text-sm text-slate-500">Speaker insights haven&apos;t been generated for this meeting yet.</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry} className="border-slate-200 text-slate-600 hover:bg-slate-50">
        <RefreshCw className="mr-2 h-3.5 w-3.5" />Try again
      </Button>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 rounded-xl border border-red-100 bg-white px-6 py-16 text-center shadow-sm">
      <p className="text-sm font-semibold text-red-700">Failed to load speaker insights</p>
      {message && <p className="text-xs text-red-500 max-w-sm">{message}</p>}
      <Button variant="outline" size="sm" onClick={onRetry} className="border-red-200 text-red-600 hover:bg-red-50">
        <RefreshCw className="mr-2 h-3.5 w-3.5" />Try again
      </Button>
    </div>
  );
}

export default function SpeakerInsightsDashboard({ meetingId }: SpeakerInsightsDashboardProps) {
  const {
    speakers, filteredSpeakers, overallStats,
    dominantSpeaker, searchQuery, setSearchQuery,
    sortKey, setSortKey, isLoading, isError, errorMessage, refetch, meetingTitle,
  } = useSpeakerInsights(meetingId);

  if (isError) return (
    <div className="w-full max-w-[1400px] mx-auto px-4 py-12 sm:px-6 lg:px-8">
      <ErrorState message={errorMessage} onRetry={refetch} />
    </div>
  );

  return (
    <main className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8" aria-label="Speaker Insights">
      <div className="flex flex-col gap-8">

        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
                <Users className="h-4 w-4 text-indigo-600" />
              </div>
              {isLoading ? <Skeleton className="h-8 w-56" /> : (
                <h1 className="text-2xl font-bold text-slate-900 leading-tight truncate">Speaker Insights</h1>
              )}
            </div>
            <div className="pl-10 flex flex-wrap items-center gap-2">
              {isLoading ? <Skeleton className="h-5 w-32 rounded-full" /> : (
                <>
                  <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 text-xs text-slate-500">{meetingTitle}</Badge>
                  {dominantSpeaker && (
                    <span className="text-xs text-slate-400">Dominant: <strong className="text-slate-600">{dominantSpeaker}</strong></span>
                  )}
                </>
              )}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={refetch} disabled={isLoading}
            className="shrink-0 self-start gap-2 border-slate-200 text-slate-600 hover:bg-slate-50">
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            Refresh
          </Button>
        </div>

        <Separator className="bg-slate-100" />

        {/* Stats */}
        <SpeakerStatistics stats={overallStats} isLoading={isLoading} />

        {/* Charts */}
        <SpeakerCharts speakers={[...filteredSpeakers]} isLoading={isLoading} />

        {/* Ranking */}
        <SpeakerRanking speakers={[...speakers]} isLoading={isLoading} />

        {/* Search + Sort + Grid */}
        {!isLoading && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 top-1/2 -translate-y-1/2" />
                <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search speakers…" aria-label="Search speakers"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm text-slate-800 shadow-sm placeholder-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-500">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SpeakerSortKey)}
                  className="h-9 rounded-xl border border-slate-200 bg-white pl-7 pr-7 text-xs font-medium text-slate-700 shadow-sm appearance-none cursor-pointer focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100">
                  {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <span className="text-xs text-slate-400">{filteredSpeakers.length} of {speakers.length}</span>
            </div>

            {filteredSpeakers.length === 0
              ? <EmptyState onRetry={refetch} />
              : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" role="list" aria-label="Speaker cards">
                  {filteredSpeakers.map((s, i) => (
                    <div key={s.speaker} role="listitem">
                      <SpeakerCard speaker={s} isTopSpeaker={i === 0 && sortKey === "talk_time"} />
                    </div>
                  ))}
                </div>
              )
            }
          </>
        )}
      </div>
    </main>
  );
}
