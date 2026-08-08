/**
 * components/timeline/MeetingTimelinePage.tsx
 *
 * Root container for Module 5 — Meeting Timeline.
 *
 * Owns:
 *   - useTimeline hook (all data + state)
 *   - Layout:
 *       1. TimelineHeader
 *       2. TimelineStatistics
 *       3. Search bar
 *       4. TimelineFilters
 *       5. Timeline event list (TimelineEvent × N)
 *       6. EmptyTimeline
 *
 * Does NOT own: routing, QueryClientProvider, global nav, auth.
 */

"use client";

import React, { useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Search, X, ChevronUp, ChevronDown } from "lucide-react";
import { useTimeline } from "@/hooks/useTimeline";
import TimelineHeader from "./TimelineHeader";
import TimelineStatistics from "./TimelineStatistics";
import TimelineFilters from "./TimelineFilters";
import TimelineEvent from "./TimelineEvent";
import EmptyTimeline from "./EmptyTimeline";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MeetingTimelinePageProps {
  readonly meetingId: number;
}

// ---------------------------------------------------------------------------
// Inline search bar (no dedicated file needed — simple enough)
// ---------------------------------------------------------------------------

interface TimelineSearchProps {
  readonly value: string;
  readonly onChange: (q: string) => void;
  readonly matchCount: number;
  readonly activeMatchIndex: number;
  readonly onNext: () => void;
  readonly onPrev: () => void;
}

function TimelineSearch({
  value,
  onChange,
  matchCount,
  activeMatchIndex,
  onNext,
  onPrev,
}: TimelineSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasQuery = value.trim().length > 0;
  const hasMatches = matchCount > 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") { onChange(""); inputRef.current?.blur(); }
    if (e.key === "Enter") {
      e.preventDefault();
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      e.shiftKey ? onPrev() : onNext();
    }
  };

  return (
    <div role="search" aria-label="Search timeline" className="relative flex items-center">
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search timeline events… (Enter to navigate)"
        aria-label="Search timeline events"
        className={cn(
          "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10",
          "text-sm text-slate-800 placeholder-slate-400 shadow-sm",
          "transition-colors focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
          hasQuery ? "pr-36" : "pr-4"
        )}
      />
      {hasQuery && (
        <div className="absolute right-2 flex items-center gap-1">
          <span
            aria-live="polite"
            className={cn(
              "rounded-md px-2 py-0.5 text-xs font-medium tabular-nums",
              hasMatches ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-400"
            )}
          >
            {hasMatches ? `${activeMatchIndex + 1} / ${matchCount}` : "No results"}
          </span>
          <button
            type="button" onClick={onPrev} disabled={!hasMatches}
            aria-label="Previous match"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button" onClick={onNext} disabled={!hasMatches}
            aria-label="Next match"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button" onClick={() => onChange("")}
            aria-label="Clear search"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function MeetingTimelinePage({ meetingId }: MeetingTimelinePageProps) {
  const {
    events,
    filteredEvents,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    matchingIndices,
    activeMatchIndex,
    nextMatch,
    prevMatch,
    isLoading,
    isError,
    errorMessage,
    refetch,
    speakerOptions,
    typeOptions,
    stats,
    meetingTitle,
    meetingDuration,
  } = useTimeline(meetingId);

  // Ref map for auto-scroll to active search match
  const eventRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (matchingIndices.length === 0) return;
    const activeIdx = matchingIndices[activeMatchIndex % matchingIndices.length];
    const el = eventRefs.current.get(activeIdx);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeMatchIndex, matchingIndices]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    filters.speaker !== null ||
    filters.eventType !== null;

  // ── Error state ─────────────────────────────────────────────────────────
  if (isError) {
    return (
      <div className="w-full max-w-[1400px] mx-auto px-4 py-12 sm:px-6 lg:px-8">
        <EmptyTimeline variant="error" errorMessage={errorMessage} onRetry={refetch} />
      </div>
    );
  }

  return (
    <main
      className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8"
      aria-label="Meeting Timeline"
    >
      <div className="flex flex-col gap-8">

        {/* ── 1. Header ──────────────────────────────────────────────── */}
        <TimelineHeader
          meetingTitle={meetingTitle}
          totalEvents={stats.totalEvents}
          durationSeconds={meetingDuration}
          activeTypes={typeOptions}
          isLoading={isLoading}
          onRefresh={refetch}
        />

        <Separator className="bg-slate-100" />

        {/* ── 2. Statistics ───────────────────────────────────────────── */}
        <TimelineStatistics stats={stats} isLoading={isLoading} />

        {/* ── 3. Search ───────────────────────────────────────────────── */}
        <TimelineSearch
          value={searchQuery}
          onChange={setSearchQuery}
          matchCount={matchingIndices.length}
          activeMatchIndex={activeMatchIndex}
          onNext={nextMatch}
          onPrev={prevMatch}
        />

        {/* ── 4. Filters ──────────────────────────────────────────────── */}
        {(!isLoading || events.length > 0) && (
          <TimelineFilters
            filters={filters}
            onFiltersChange={setFilters}
            speakerOptions={speakerOptions}
            typeOptions={typeOptions}
            totalVisible={filteredEvents.length}
            totalAll={events.length}
          />
        )}

        {/* ── 5. Event list ───────────────────────────────────────────── */}
        {isLoading ? (
          // Skeleton list
          <div className="space-y-0">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="h-9 w-9 rounded-full bg-slate-100 animate-pulse" />
                  {i < 5 && <div className="mt-1 w-px flex-1 bg-slate-100 min-h-[52px]" />}
                </div>
                <div
                  className={cn(
                    "flex-1 rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3.5 animate-pulse",
                    i < 5 && "mb-3"
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="h-5 w-24 rounded-full bg-slate-200" />
                    <div className="h-4 w-12 rounded bg-slate-200" />
                  </div>
                  <div className="h-4 w-full rounded bg-slate-200 mb-1.5" />
                  <div className="h-4 w-3/4 rounded bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <EmptyTimeline
            variant={hasActiveFilter ? "no-match" : "empty"}
            onClear={() => {
              setSearchQuery("");
              setFilters({ speaker: null, eventType: null });
            }}
            onRetry={refetch}
          />
        ) : (
          <div role="list" aria-label="Timeline events">
            {filteredEvents.map((event, idx) => {
              const isActiveMatch =
                matchingIndices.length > 0 &&
                event.index === matchingIndices[activeMatchIndex % matchingIndices.length];
              return (
                <div key={event.index} role="listitem">
                  <TimelineEvent
                    event={event}
                    isLast={idx === filteredEvents.length - 1}
                    isActive={isActiveMatch}
                    searchQuery={searchQuery}
                    eventRef={(el) => {
                      if (el) eventRefs.current.set(event.index, el);
                      else eventRefs.current.delete(event.index);
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}

      </div>
    </main>
  );
}
