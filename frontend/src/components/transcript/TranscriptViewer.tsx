/**
 * components/transcript/TranscriptViewer.tsx
 *
 * Root container for the Transcript Viewer module.
 *
 * Owns:
 *   - useTranscript hook (all data fetching + state)
 *   - Layout composition in spec order:
 *       1. TranscriptHeader
 *       2. TranscriptStatistics
 *       3. TranscriptSearch
 *       4. TranscriptFilters
 *       5. TranscriptList
 *
 * Does NOT own:
 *   - Routing
 *   - Authentication
 *   - Global layout / sidebar
 *   - QueryClientProvider (provided by the page)
 */

"use client";

import React, { useMemo } from "react";
import { cn } from "@/lib/utils";
import { useTranscript } from "@/hooks/useTranscript";
import TranscriptHeader from "./TranscriptHeader";
import TranscriptStatistics from "./TranscriptStatistics";
import TranscriptSearch from "./TranscriptSearch";
import TranscriptFilters from "./TranscriptFilters";
import TranscriptList from "./TranscriptList";
import EmptyTranscript from "./EmptyTranscript";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptViewerProps {
  readonly meetingId: number;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TranscriptViewer({ meetingId }: TranscriptViewerProps) {
  const {
    segments,
    filteredSegments,
    highlights,
    meta,
    stats,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    isLoading,
    isError,
    errorMessage,
    refetch,
    matchCount,
    activeMatchIndex,
    nextMatch,
    prevMatch,
    speakerOptions,
  } = useTranscript(meetingId);

  // Ordered list of segment indices that have search matches (for list scroll)
  const matchingSegmentIndices: readonly number[] = useMemo(
    () => Object.keys(highlights).map(Number).sort((a, b) => a - b),
    [highlights]
  );

  // ── Error state ───────────────────────────────────────────────────────────
  if (isError) {
    return (
      <div className="w-full max-w-[1400px] mx-auto px-4 py-12 sm:px-6 lg:px-8">
        <EmptyTranscript
          variant="error"
          errorMessage={errorMessage}
          onRetry={refetch}
        />
      </div>
    );
  }

  const hasActiveSearch =
    searchQuery.trim().length > 0 || filters.speaker !== null;

  return (
    <main
      className="w-full max-w-[1400px] mx-auto px-4 py-8 sm:px-6 lg:px-8"
      aria-label="Transcript Viewer"
    >
      <div className="flex flex-col gap-6">

        {/* 1. Header */}
        <TranscriptHeader
          meta={meta}
          stats={stats}
          segments={segments}
          isLoading={isLoading}
          onRefresh={refetch}
          isRefreshing={false}
        />

        {/* 2. Statistics */}
        <TranscriptStatistics stats={stats} isLoading={isLoading} />

        {/* 3. Search */}
        <TranscriptSearch
          value={searchQuery}
          onChange={setSearchQuery}
          matchCount={matchCount}
          activeMatchIndex={activeMatchIndex}
          onNext={nextMatch}
          onPrev={prevMatch}
        />

        {/* 4. Filters */}
        {(speakerOptions.length > 1 || !isLoading) && (
          <TranscriptFilters
            filters={filters}
            onFiltersChange={setFilters}
            speakerOptions={speakerOptions}
            totalVisible={filteredSegments.length}
            totalAll={segments.length}
          />
        )}

        {/* 5. Transcript list */}
        <TranscriptList
          segments={filteredSegments}
          highlights={highlights}
          activeMatchIndex={activeMatchIndex}
          matchingSegmentIndices={matchingSegmentIndices}
          isLoading={isLoading}
          onClearSearch={() => {
            setSearchQuery("");
            setFilters({ speaker: null });
          }}
          hasActiveSearch={hasActiveSearch}
        />

      </div>
    </main>
  );
}
