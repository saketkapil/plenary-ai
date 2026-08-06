/**
 * components/transcript/TranscriptList.tsx
 *
 * Renders transcript segments with simple pagination.
 * 50 items shown initially, "Load more" button adds 50 at a time.
 * No virtualisation — avoids duplication bugs with TanStack Virtual.
 */

"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import TranscriptCard from "./TranscriptCard";
import EmptyTranscript from "./EmptyTranscript";
import type { EnrichedSegment, HighlightRange } from "@/types/transcript";

const PAGE_SIZE = 50;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptListProps {
  readonly segments: readonly EnrichedSegment[];
  readonly highlights: Readonly<Record<number, readonly HighlightRange[]>>;
  readonly activeMatchIndex: number;
  readonly matchingSegmentIndices: readonly number[];
  readonly isLoading?: boolean;
  readonly onClearSearch?: () => void;
  readonly hasActiveSearch: boolean;
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

function LoadingSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading transcript">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="flex gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm"
        >
          <Skeleton className="mt-0.5 h-8 w-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function TranscriptList({
  segments,
  highlights,
  activeMatchIndex,
  matchingSegmentIndices,
  isLoading = false,
  onClearSearch,
  hasActiveSearch,
}: TranscriptListProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [highlightedRow, setHighlightedRow] = useState<number | null>(null);
  const activeMatchRef = useRef<HTMLDivElement>(null);
  const [prevSegments, setPrevSegments] = useState(segments);

  // Reset pagination when segments change (filter/search)
  if (prevSegments !== segments) {
    setPrevSegments(segments);
    setVisibleCount(PAGE_SIZE);
  }

  // Debug: check for duplicates
  if (typeof window !== "undefined" && segments.length > 0) {
    const ids = segments.map((s) => s.id);
    const uniqueIds = new Set(ids);
    if (ids.length !== uniqueIds.size) {
      console.warn(`⚠️ DUPLICATE SEGMENTS DETECTED: ${ids.length} total, ${uniqueIds.size} unique`);
    }
  }

  // Scroll to active search match
  useEffect(() => {
    if (activeMatchRef.current) {
      activeMatchRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeMatchIndex]);

  const handleTimestampClick = useCallback((segIndex: number) => {
    setHighlightedRow(segIndex);
  }, []);

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => prev + PAGE_SIZE);
  }, []);

  if (isLoading) return <LoadingSkeleton />;

  if (segments.length === 0) {
    return (
      <EmptyTranscript
        variant={hasActiveSearch ? "no-match" : "empty"}
        onClear={onClearSearch}
      />
    );
  }

  const activeMatchSegmentIndex =
    matchingSegmentIndices.length > 0
      ? matchingSegmentIndices[activeMatchIndex % matchingSegmentIndices.length]
      : null;

  const visibleSegments = segments.slice(0, visibleCount);
  const hasMore = visibleCount < segments.length;

  return (
    <div className="space-y-3" role="list" aria-label="Transcript segments">
      {visibleSegments.map((seg) => {
        const isActive = seg.index === activeMatchSegmentIndex;
        return (
          <div
            key={seg.id}
            role="listitem"
            ref={isActive ? (activeMatchRef as React.RefObject<HTMLDivElement>) : undefined}
          >
            <TranscriptCard
              segment={seg}
              highlights={highlights[seg.index]}
              isActiveMatch={isActive}
              isHighlighted={seg.index === highlightedRow}
              onTimestampClick={() => handleTimestampClick(seg.index)}
            />
          </div>
        );
      })}

      {hasMore && (
        <div className="flex items-center justify-center gap-3 pt-4 pb-8">
          <span className="text-xs text-slate-400">
            Showing {visibleCount} of {segments.length}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleLoadMore}
            className="border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            Load {Math.min(PAGE_SIZE, segments.length - visibleCount)} more
          </Button>
        </div>
      )}
    </div>
  );
}
