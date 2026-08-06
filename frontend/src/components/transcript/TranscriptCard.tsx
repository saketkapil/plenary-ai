/**
 * components/transcript/TranscriptCard.tsx
 *
 * Renders a single transcript segment — speaker badge, timestamp,
 * text (with optional search highlights), word count, and hover actions.
 *
 * This is a pure presentation component.
 * All data is passed via props; no hooks, no service calls.
 */

import React, { useCallback, useState } from "react";
import { Copy, Bookmark, Share2, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";
import SpeakerBadge from "./SpeakerBadge";
import TranscriptTimestamp from "./TranscriptTimestamp";
import type { EnrichedSegment, HighlightRange } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptCardProps {
  readonly segment: EnrichedSegment;
  /** Highlight ranges within the segment text (from search). */
  readonly highlights?: readonly HighlightRange[];
  /** Whether this card is the currently active search match. */
  readonly isActiveMatch?: boolean;
  /** Whether this row is highlighted (e.g. after clicking its timestamp). */
  readonly isHighlighted?: boolean;
  /** Called when the timestamp chip is clicked. */
  readonly onTimestampClick?: (seconds: number) => void;
  /** Forwarded ref so the list can scroll this card into view. */
  readonly cardRef?: React.Ref<HTMLElement>;
}

// ---------------------------------------------------------------------------
// HighlightedText — renders text with matched spans highlighted
// ---------------------------------------------------------------------------

interface HighlightedTextProps {
  readonly text: string;
  readonly ranges: readonly HighlightRange[];
  readonly isActiveMatch: boolean;
}

function HighlightedText({ text, ranges, isActiveMatch }: HighlightedTextProps) {
  if (ranges.length === 0) {
    return <span>{text}</span>;
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  ranges.forEach((range, i) => {
    if (cursor < range.start) {
      parts.push(
        <span key={`pre-${i}`}>{text.slice(cursor, range.start)}</span>
      );
    }
    parts.push(
      <mark
        key={`mark-${i}`}
        className={cn(
          "rounded-sm px-0.5 not-italic",
          isActiveMatch
            ? "bg-indigo-200 text-indigo-900"
            : "bg-amber-100 text-amber-900"
        )}
      >
        {text.slice(range.start, range.end)}
      </mark>
    );
    cursor = range.end;
  });

  if (cursor < text.length) {
    parts.push(<span key="post">{text.slice(cursor)}</span>);
  }

  return <>{parts}</>;
}

// ---------------------------------------------------------------------------
// HoverActions
// ---------------------------------------------------------------------------

interface HoverActionsProps {
  readonly text: string;
}

function HoverActions({ text }: HoverActionsProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — silently ignore
    }
  }, [text]);

  return (
    <div
      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150"
      aria-label="Segment actions"
    >
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Copied" : "Copy segment text"}
        title={copied ? "Copied!" : "Copy to clipboard"}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors",
          "hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
          copied && "text-emerald-600 hover:text-emerald-600"
        )}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>

      <button
        type="button"
        aria-label="Bookmark segment (UI only)"
        title="Bookmark"
        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <Bookmark className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        aria-label="Share segment (UI only)"
        title="Share"
        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <Share2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function TranscriptCardInner(
  {
    segment,
    highlights = [],
    isActiveMatch = false,
    isHighlighted = false,
    onTimestampClick,
    cardRef,
  }: TranscriptCardProps,
) {
  return (
    <article
      ref={cardRef as React.Ref<HTMLElement>}
      id={`segment-${segment.id}`}
      aria-label={`${segment.speaker_label} at ${segment.start_time ?? 0} seconds`}
      className={cn(
        "group relative flex gap-3 rounded-xl border bg-white px-4 py-3.5",
        "shadow-sm transition-all duration-200",
        "hover:shadow-md hover:border-slate-300 hover:-translate-y-px",
        isHighlighted || isActiveMatch
          ? "border-indigo-300 bg-indigo-50/40 shadow-indigo-100"
          : "border-slate-200"
      )}
    >
      {/* Left: avatar column */}
      <div className="shrink-0 pt-0.5">
        <SpeakerBadge
          label={segment.speaker_label}
          initials={segment.speaker_initials}
          colorIndex={segment.speaker_color_index}
          size="md"
          showName={false}
        />
      </div>

      {/* Right: content column */}
      <div className="min-w-0 flex-1 space-y-1.5">
        {/* Row 1: speaker name + timestamp + hover actions */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-semibold text-slate-800 leading-none">
            {segment.speaker_label}
          </span>

          <TranscriptTimestamp
            seconds={segment.start_time}
            isActive={isHighlighted}
            onClick={onTimestampClick}
          />

          {/* Spacer pushes actions to the right */}
          <span className="flex-1" />

          <HoverActions text={segment.text} />
        </div>

        {/* Row 2: transcript text */}
        <p className="text-sm leading-relaxed text-slate-700">
          <HighlightedText
            text={segment.text}
            ranges={highlights}
            isActiveMatch={isActiveMatch}
          />
        </p>

        {/* Row 3: word count */}
        <p className="text-xs text-slate-400">
          {segment.word_count} {segment.word_count === 1 ? "word" : "words"}
        </p>
      </div>
    </article>
  );
}

const TranscriptCard = React.memo(TranscriptCardInner);
TranscriptCard.displayName = "TranscriptCard";
export default TranscriptCard;
