/**
 * components/timeline/TimelineLegend.tsx
 *
 * Colour-coded legend showing all event types present in the timeline.
 * Shown in the header area on desktop. Collapses to a compact strip on mobile.
 *
 * Pure presentation.
 */

import React from "react";
import { cn } from "@/lib/utils";
import {
  Lightbulb,
  CheckSquare,
  AlertTriangle,
  GitCommitHorizontal,
  Zap,
} from "lucide-react";
import { TIMELINE_EVENT_CONFIG } from "@/types/timeline";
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
// Types
// ---------------------------------------------------------------------------

export interface TimelineLegendProps {
  /** Only show types that actually appear in the current event list. */
  readonly activeTypes: readonly TimelineEventType[];
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TimelineLegend({
  activeTypes,
  className,
}: TimelineLegendProps) {
  if (activeTypes.length === 0) return null;

  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}
      aria-label="Timeline event type legend"
    >
      {activeTypes.map((type) => {
        const cfg = TIMELINE_EVENT_CONFIG[type];
        const Icon = EVENT_ICONS[type];
        return (
          <div
            key={type}
            className="flex items-center gap-1.5 text-xs text-slate-500"
          >
            <div
              className={cn(
                "flex h-5 w-5 items-center justify-center rounded-full border",
                cfg.dotBg,
                cfg.dotBorder
              )}
              aria-hidden="true"
            >
              <Icon className={cn("h-2.5 w-2.5", cfg.iconClass)} />
            </div>
            <span>{cfg.label}</span>
          </div>
        );
      })}
    </div>
  );
}
