/**
 * components/intelligence/MeetingTimeline.tsx
 *
 * Vertical chronological timeline of key meeting events.
 * Events are always sorted ascending (earliest first).
 *
 * Features:
 *   - Event type icons (decision, risk, action, topic, key moment)
 *   - Timestamp badge (mm:ss / hh:mm:ss)
 *   - Speaker attribution when available
 *   - Connector line between events
 *   - Smooth fade-in per event row
 *   - Loading skeleton (mirrors event rows)
 *   - Error state, empty state
 *
 * Presentation-only: receives all data via props.
 */

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  GitCommitHorizontal,
  CheckSquare,
  AlertTriangle,
  Lightbulb,
  Zap,
  User,
  Clock,
  AlertCircle,
  FileX,
  CalendarRange,
} from "lucide-react";
import type { TimelineEvent, TimelineEventType } from "@/types/intelligence";
import { formatTimestamp } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MeetingTimelineProps {
  readonly events: readonly TimelineEvent[];
  readonly isLoading?: boolean;
  readonly errorMessage?: string | null;
}

// ---------------------------------------------------------------------------
// Event type config
// ---------------------------------------------------------------------------

interface EventTypeConfig {
  readonly label: string;
  readonly icon: React.ElementType;
  readonly iconClass: string;
  readonly dotClass: string;
  readonly badgeClass: string;
}

const EVENT_TYPE_CONFIG: Record<TimelineEventType, EventTypeConfig> = {
  decision: {
    label: "Decision",
    icon: Lightbulb,
    iconClass: "text-amber-600",
    dotClass: "bg-amber-100 border-amber-300",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  risk_raised: {
    label: "Risk Raised",
    icon: AlertTriangle,
    iconClass: "text-red-500",
    dotClass: "bg-red-100 border-red-300",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  action_assigned: {
    label: "Action Assigned",
    icon: CheckSquare,
    iconClass: "text-emerald-600",
    dotClass: "bg-emerald-100 border-emerald-300",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  topic_transition: {
    label: "Topic Change",
    icon: GitCommitHorizontal,
    iconClass: "text-blue-500",
    dotClass: "bg-blue-100 border-blue-300",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  key_moment: {
    label: "Key Moment",
    icon: Zap,
    iconClass: "text-indigo-600",
    dotClass: "bg-indigo-100 border-indigo-300",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

// ---------------------------------------------------------------------------
// Sort — always ascending by timestamp
// ---------------------------------------------------------------------------

function sortEventsAscending(events: readonly TimelineEvent[]): TimelineEvent[] {
  return [...events].sort((a, b) => a.timestamp - b.timestamp);
}

// ---------------------------------------------------------------------------
// Single timeline event row
// ---------------------------------------------------------------------------

interface TimelineEventRowProps {
  readonly event: TimelineEvent;
  readonly isLast: boolean;
}

function TimelineEventRow({ event, isLast }: TimelineEventRowProps) {
  const config = EVENT_TYPE_CONFIG[event.event_type];
  const Icon = config.icon;

  return (
    <div className="relative flex gap-4">
      {/* Left column: dot + connector line */}
      <div className="flex flex-col items-center">
        {/* Event dot / icon */}
        <div
          className={cn(
            "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center",
            "rounded-full border-2 shadow-sm",
            "transition-transform duration-200 group-hover:scale-105",
            config.dotClass
          )}
          aria-hidden="true"
        >
          <Icon className={cn("h-4 w-4", config.iconClass)} />
        </div>

        {/* Vertical connector — hidden for last event */}
        {!isLast && (
          <div
            className="mt-1 w-px flex-1 bg-slate-200 min-h-[24px]"
            aria-hidden="true"
          />
        )}
      </div>

      {/* Right column: content */}
      <div
        className={cn(
          "group flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3",
          "shadow-sm transition-all duration-200 ease-out",
          "hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300",
          !isLast && "mb-3"
        )}
      >
        {/* Top row: type badge + timestamp */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          {/* Event type badge */}
          <Badge
            variant="outline"
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              config.badgeClass
            )}
          >
            <Icon className="h-3 w-3" aria-hidden="true" />
            {config.label}
          </Badge>

          {/* Timestamp */}
          <div
            className="flex items-center gap-1 text-xs text-slate-400 font-mono"
            title={`${formatTimestamp(event.timestamp)} from start`}
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatTimestamp(event.timestamp)}
          </div>
        </div>

        {/* Description */}
        <p className="text-sm leading-relaxed text-slate-700">
          {event.description}
        </p>

        {/* Speaker attribution */}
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

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function TimelineSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-5 w-36" />
        </div>
      </CardHeader>
      <CardContent className="px-6 pb-6">
        <div className="space-y-0">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              {/* Dot + line column */}
              <div className="flex flex-col items-center">
                <Skeleton className="h-9 w-9 rounded-full" />
                {i < 4 && (
                  <div className="mt-1 w-px flex-1 bg-slate-100 min-h-[52px]" />
                )}
              </div>
              {/* Content */}
              <div
                className={cn(
                  "flex-1 rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3",
                  i < 4 && "mb-3"
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-4 w-12" />
                </div>
                <Skeleton className="h-4 w-full mb-1.5" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Error / Empty states
// ---------------------------------------------------------------------------

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="rounded-xl border border-red-100 bg-red-50/40 shadow-sm">
      <CardContent className="px-6 py-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
          <p className="text-sm font-medium text-red-700">
            Failed to load meeting timeline
          </p>
          <p className="text-xs text-red-500 max-w-sm">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardContent className="px-6 py-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
            <FileX className="h-5 w-5 text-slate-400" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-slate-500">
            No timeline events available
          </p>
          <p className="text-xs text-slate-400 max-w-sm">
            No key moments were extracted from this meeting. Timeline events
            are generated from decisions, risks, and action items in the transcript.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * MeetingTimeline
 *
 * Vertical chronological timeline of all key meeting events.
 * Events are sorted ascending (earliest first, never reversed).
 * Full-width layout — designed to span the page content column.
 */
export default function MeetingTimeline({
  events,
  isLoading = false,
  errorMessage = null,
}: MeetingTimelineProps) {
  if (isLoading) return <TimelineSkeleton />;
  if (errorMessage) return <ErrorState message={errorMessage} />;
  if (events.length === 0) return <EmptyState />;

  const sorted = sortEventsAscending(events);

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-6">
        <CardTitle className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100"
              aria-hidden="true"
            >
              <CalendarRange className="h-4 w-4 text-slate-600" />
            </div>
            <div>
              <span className="text-base font-semibold text-slate-900">
                Meeting Timeline
              </span>
              <span className="ml-2 text-sm font-normal text-slate-400">
                ({events.length} {events.length === 1 ? "event" : "events"})
              </span>
            </div>
          </div>

          {/* Legend — desktop only */}
          <div
            className="hidden lg:flex items-center gap-3"
            aria-label="Timeline legend"
          >
            {(
              [
                "decision",
                "action_assigned",
                "risk_raised",
                "key_moment",
              ] as TimelineEventType[]
            ).map((type) => {
              const cfg = EVENT_TYPE_CONFIG[type];
              const LegendIcon = cfg.icon;
              return (
                <div
                  key={type}
                  className="flex items-center gap-1 text-xs text-slate-400"
                >
                  <LegendIcon
                    className={cn("h-3 w-3", cfg.iconClass)}
                    aria-hidden="true"
                  />
                  <span>{cfg.label}</span>
                </div>
              );
            })}
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent className="px-6 pb-6">
        <div role="list" aria-label="Meeting timeline events">
          {sorted.map((event, i) => (
            <div key={i} role="listitem">
              <TimelineEventRow
                event={event}
                isLast={i === sorted.length - 1}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
