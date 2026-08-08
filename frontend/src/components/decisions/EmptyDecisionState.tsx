/**
 * components/decisions/EmptyDecisionState.tsx
 *
 * Shown when:
 *   - variant="empty"    — no decisions in this meeting
 *   - variant="no-match" — search/filter returned no results
 *   - variant="error"    — fetch failed
 *
 * Pure presentation.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { RefreshCw, SearchX, Lightbulb, AlertCircle } from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EmptyDecisionStateProps {
  readonly variant: "empty" | "no-match" | "error";
  readonly errorMessage?: string | null;
  readonly onClear?: () => void;
  readonly onRetry?: () => void;
  readonly isRetrying?: boolean;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const CONFIGS = {
  empty: {
    Icon: Lightbulb,
    iconBg: "bg-amber-50",
    iconColor: "text-amber-400",
    title: "No decisions recorded",
    description:
      "No key decisions were extracted from this meeting. Decisions are identified from agreements, approvals, and conclusions in the transcript.",
    accentColor: "border-slate-200",
  },
  "no-match": {
    Icon: SearchX,
    iconBg: "bg-slate-100",
    iconColor: "text-slate-400",
    title: "No results found",
    description:
      "No decisions match your current search or filters. Try adjusting your search terms or clearing the active filters.",
    accentColor: "border-slate-200",
  },
  error: {
    Icon: AlertCircle,
    iconBg: "bg-red-50",
    iconColor: "text-red-400",
    title: "Failed to load decisions",
    description: "",
    accentColor: "border-red-100",
  },
} as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function EmptyDecisionState({
  variant,
  errorMessage,
  onClear,
  onRetry,
  isRetrying = false,
}: EmptyDecisionStateProps) {
  const cfg = CONFIGS[variant];
  const Icon = cfg.Icon;
  const description =
    variant === "error" && errorMessage ? errorMessage : cfg.description;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-5 rounded-xl border bg-white px-6 py-16 text-center shadow-sm",
        cfg.accentColor
      )}
      role="status"
      aria-label={cfg.title}
    >
      {/* Icon */}
      <div
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-full",
          cfg.iconBg
        )}
        aria-hidden="true"
      >
        <Icon className={cn("h-7 w-7", cfg.iconColor)} />
      </div>

      {/* Text */}
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold text-slate-800">{cfg.title}</h3>
        {description && (
          <p className="text-sm leading-relaxed text-slate-500">{description}</p>
        )}
      </div>

      {/* Actions */}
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
