/**
 * components/transcript/TranscriptList.tsx
 *
 * Renders the filtered transcript segment list.
 *
 * Performance:
 *   - Under 300 segments → plain mapped list (no overhead)
 *   - 300+ segments     → windowed list via @tanstack/react-virtual
 *     (only ~10-15 DOM nodes rendered at a time regardless of total count)
 *
 * Behaviour:
 *   - Auto-scrolls to the active search match when it changes
 *   - Highlights clicked timestamp rows
 *   - Passes highlight ranges down to each TranscriptCard
 */

"use client";

import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Skeleton } from "@/components/ui/skeleton";
import TranscriptCard from "./TranscriptCard";
import EmptyTranscript from "./EmptyTranscript";
import type { EnrichedSegment, HighlightRange } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const VIRTUALISE_THRESHOLD = 300;
const ESTIMATED_ROW_HEIGHT = 120; // px — overestimate is fine for virtual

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
// Skeleton rows shown while loading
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
// Plain (non-virtualised) list — under threshold
// ---------------------------------------------------------------------------

interface PlainListProps {
  readonly segments: readonly EnrichedSegment[];
  readonly highlights: Readonly<Record<number, readonly HighlightRange[]>>;
  readonly activeMatchSegmentIndex: number | null;
  readonly highlightedRow: number | null;
  readonly onTimestampClick: (segIndex: number, seconds: number) => void;
  readonly activeMatchRef: React.RefObject<HTMLElement | null>;
}

function PlainList({
  segments,
  highlights,
  activeMatchSegmentIndex,
  highlightedRow,
  onTimestampClick,
  activeMatchRef,
}: PlainListProps) {
  return (
    <div className="space-y-3" role="list" aria-label="Transcript segments">
      {segments.map((seg) => {
        const isActive = seg.index === activeMatchSegmentIndex;
        return (
          <div key={seg.id} role="listitem">
            <TranscriptCard
              segment={seg}
              highlights={highlights[seg.index]}
              isActiveMatch={isActive}
              isHighlighted={seg.index === highlightedRow}
              onTimestampClick={(s) => onTimestampClick(seg.index, s)}
              cardRef={isActive ? (activeMatchRef as React.Ref<HTMLElement>) : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Virtualised list — at or above threshold
// ---------------------------------------------------------------------------

interface VirtualListProps extends PlainListProps {
  readonly containerRef: React.RefObject<HTMLDivElement | null>;
}

function VirtualList({
  segments,
  highlights,
  activeMatchSegmentIndex,
  highlightedRow,
  onTimestampClick,
  activeMatchRef,
  containerRef,
}: VirtualListProps) {
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: segments.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    overscan: 10,
  });

  const items = virtualizer.getVirtualItems();

  return (
    <div
      style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}
      role="list"
      aria-label="Transcript segments"
    >
      {items.map((vItem) => {
        const seg = segments[vItem.index];
        const isActive = seg.index === activeMatchSegmentIndex;
        return (
          <div
            key={seg.id}
            role="listitem"
            data-index={vItem.index}
            ref={virtualizer.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${vItem.start}px)`,
              paddingBottom: "12px",
            }}
          >
            <TranscriptCard
              segment={seg}
              highlights={highlights[seg.index]}
              isActiveMatch={isActive}
              isHighlighted={seg.index === highlightedRow}
              onTimestampClick={(s) => onTimestampClick(seg.index, s)}
              cardRef={isActive ? (activeMatchRef as React.Ref<HTMLElement>) : undefined}
            />
          </div>
        );
      })}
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
  const containerRef = useRef<HTMLDivElement>(null);
  const activeMatchRef = useRef<HTMLElement>(null);
  const [highlightedRow, setHighlightedRow] = useState<number | null>(null);

  // Derive which segment index the active match points to
  const activeMatchSegmentIndex: number | null =
    matchingSegmentIndices.length > 0
      ? (matchingSegmentIndices[activeMatchIndex % matchingSegmentIndices.length] ?? null)
      : null;

  // Scroll to active match when it changes
  useEffect(() => {
    if (activeMatchRef.current) {
      activeMatchRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeMatchIndex, activeMatchSegmentIndex]);

  const handleTimestampClick = useCallback(
    (segIndex: number) => {
      setHighlightedRow(segIndex);
      // Future: seek media player to _seconds
    },
    []
  );

  if (isLoading) return <LoadingSkeleton />;

  if (segments.length === 0) {
    return (
      <EmptyTranscript
        variant={hasActiveSearch ? "no-match" : "empty"}
        onClear={onClearSearch}
      />
    );
  }

  const useVirtual = segments.length >= VIRTUALISE_THRESHOLD;

  const sharedProps: PlainListProps = {
    segments,
    highlights,
    activeMatchSegmentIndex,
    highlightedRow,
    onTimestampClick: handleTimestampClick,
    activeMatchRef,
  };

  if (useVirtual) {
    return (
      <div
        ref={containerRef}
        className="overflow-y-auto"
        style={{ maxHeight: "70vh" }}
        aria-label="Virtualised transcript list"
      >
        <VirtualList {...sharedProps} containerRef={containerRef} />
      </div>
    );
  }

  return <PlainList {...sharedProps} />;
}
