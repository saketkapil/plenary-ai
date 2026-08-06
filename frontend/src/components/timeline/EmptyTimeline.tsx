/**
 * components/timeline/EmptyTimeline.tsx
 *
 * Empty / error / no-match state for the Meeting Timeline.
 * Pure presentation.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { RefreshCw, SearchX, CalendarRange, AlertCircle } from "lucide-react";

export interface EmptyTimelineProps {
  readonly variant: "empty" | "no-match" | "error";
  readonly errorMessage?: string | null;
  readonly onClear?: () => void;
  readonly onRetry?: () => void;
  readonly isRetrying?: boolean;
}

const CONFIGS = {
  empty: {
    Icon: CalendarRange,
    iconBg: "bg-indigo-50",
    iconColor: "text-indigo-400",
    title: "No timeline events",
    description:
      "No key events were extracted from this meeting. Timeline events are generated from decisions, risks, action items, and topic transitions in the transcript.",
    borderClass: "border-slate-200",
  },
  "no-match": {
    Icon: SearchX,
    iconBg: "bg-slate-100",
    iconColor: "text-slate-400",
    title: "No events match",
    description:
      "No timeline events match your current search or filters. Try adjusting your search terms or clearing active filters.",
    borderClass: "border-slate-200",
  },
  error: {
    Icon: AlertCircle,
    iconBg: "bg-red-50",
    iconColor: "text-red-400",
    title: "Failed to load timeline",
    description: "",
    borderClass: "border-red-100",
  },
} as const;

export default function EmptyTimeline({
  variant,
  errorMessage,
  onClear,
  onRetry,
  isRetrying = false,
}: EmptyTimelineProps) {
  const cfg = CONFIGS[variant];
  const Icon = cfg.Icon;
  const description =
    variant === "error" && errorMessage ? errorMessage : cfg.description;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-5 rounded-xl border bg-white px-6 py-16 text-center shadow-sm",
        cfg.borderClass
      )}
      role="status"
      aria-label={cfg.title}
    >
      <div
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-full",
          cfg.iconBg
        )}
        aria-hidden="true"
      >
        <Icon className={cn("h-7 w-7", cfg.iconColor)} />
      </div>

      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold text-slate-800">{cfg.title}</h3>
        {description && (
          <p className="text-sm leading-relaxed text-slate-500">{description}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {variant === "no-match" && onClear && (
          <Button
            variant="outline"
            size="sm"
            onClick={onClear}
            className="border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            Clear filters
          </Button>
        )}
        {(variant === "error" || variant === "empty") && onRetry && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={isRetrying}
            className="border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw
              className={cn("mr-2 h-3.5 w-3.5", isRetrying && "animate-spin")}
              aria-hidden="true"
            />
            {isRetrying ? "Retrying…" : "Try again"}
          </Button>
        )}
      </div>
    </div>
  );
}
