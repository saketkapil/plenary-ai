/**
 * components/timeline/TimelineEvent.tsx
 *
 * Renders a single timeline event row:
 *   - Animated dot with event-type icon
 *   - Vertical connector line (hidden for last event)
 *   - Type badge · timestamp
 *   - Description (with optional search highlight)
 *   - Speaker attribution
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Clock, User } from "lucide-react";
import {
  Lightbulb,
  CheckSquare,
  AlertTriangle,
  GitCommitHorizontal,
  Zap,
} from "lucide-react";
import { TIMELINE_EVENT_CONFIG } from "@/types/timeline";
import type { EnrichedTimelineEvent } from "@/types/timeline";
import type { TimelineEventType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Icon map
// ---------------------------------------------------------------------------

const EVENT_ICONS: Record<TimelineEventType, React.ElementType> = {
  decision: Lightbulb,
  action_assigned: CheckSquare,
  risk_raised: AlertTriangle,
  topic_transition: GitCommitHorizontal,
  key_moment: Zap,
};

// ---------------------------------------------------------------------------
// Highlighted text helper
// ---------------------------------------------------------------------------

interface HighlightedTextProps {
  readonly text: string;
  readonly query: string;
}

function HighlightedText({ text, query }: HighlightedTextProps) {
  if (!query.trim()) return <span>{text}</span>;

  const lower = text.toLowerCase();
  const lowerQ = query.toLowerCase().trim();
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  while (cursor < lower.length) {
    const pos = lower.indexOf(lowerQ, cursor);
    if (pos === -1) {
      parts.push(<span key={cursor}>{text.slice(cursor)}</span>);
      break;
    }
    if (pos > cursor) {
      parts.push(<span key={cursor}>{text.slice(cursor, pos)}</span>);
    }
    parts.push(
      <mark
        key={`m-${pos}`}
        className="rounded-sm bg-amber-100 px-0.5 not-italic text-amber-900"
      >
        {text.slice(pos, pos + lowerQ.length)}
      </mark>
    );
    cursor = pos + lowerQ.length;
  }

  return <>{parts}</>;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TimelineEventProps {
  readonly event: EnrichedTimelineEvent;
  readonly isLast: boolean;
  readonly isActive?: boolean;
  readonly searchQuery?: string;
  readonly eventRef?: React.Ref<HTMLDivElement>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function TimelineEventInner({
  event,
  isLast,
  isActive = false,
  searchQuery = "",
  eventRef,
}: TimelineEventProps) {
  const cfg = TIMELINE_EVENT_CONFIG[event.event_type];
  const Icon = EVENT_ICONS[event.event_type];

  return (
    <div
      ref={eventRef}
      className="relative flex gap-4"
      aria-label={`${cfg.label} at ${event.formatted_time}`}
    >
      {/* Left column: dot + connector */}
      <div className="flex flex-col items-center">
        <div
          className={cn(
            "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center",
            "rounded-full border-2 shadow-sm",
            "transition-transform duration-200 group-hover:scale-105",
            cfg.dotBg,
            cfg.dotBorder,
            isActive && "ring-2 ring-indigo-400 ring-offset-2"
          )}
          aria-hidden="true"
        >
          <Icon className={cn("h-4 w-4", cfg.iconClass)} />
        </div>

        {!isLast && (
          <div
            className={cn("mt-1 w-px flex-1 min-h-[24px]", cfg.lineColor)}
            aria-hidden="true"
          />
        )}
      </div>

      {/* Right column: card */}
      <div
        className={cn(
          "group flex-1 rounded-xl border bg-white px-4 py-3.5",
          "shadow-sm transition-all duration-200 ease-out",
          "hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300",
          !isLast && "mb-3",
          isActive
            ? "border-indigo-300 bg-indigo-50/30"
            : "border-slate-200"
        )}
      >
        {/* Top row: badge + timestamp */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <Badge
            variant="outline"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              cfg.colorClass
            )}
          >
            <Icon className="h-3 w-3" aria-hidden="true" />
            {cfg.label}
          </Badge>

          <div
            className="flex items-center gap-1 font-mono text-xs text-slate-400"
            title={`${event.formatted_time} from start`}
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            {event.formatted_time}
          </div>
        </div>

        {/* Description */}
        <p className="text-sm leading-relaxed text-slate-700">
          <HighlightedText text={event.description} query={searchQuery} />
        </p>

        {/* Speaker */}
        {event.speaker && (
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
            <User className="h-3 w-3" aria-hidden="true" />
            <span>{event.speaker}</span>
          </div>
        )}
      </div>
    </div>
  );
}

const TimelineEvent = React.memo(TimelineEventInner);
TimelineEvent.displayName = "TimelineEvent";
export default TimelineEvent;
