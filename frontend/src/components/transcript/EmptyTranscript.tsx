/**
 * components/transcript/EmptyTranscript.tsx
 *
 * Professional empty and error states for the transcript viewer.
 *
 * Variants:
 *   "empty"          — no segments returned by the API
 *   "no-match"       — segments exist but search/filter yields nothing
 *   "error"          — API call failed
 *   "not-ready"      — meeting is still processing
 */

import React from "react";
import {
  FileX,
  SearchX,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EmptyTranscriptVariant =
  | "empty"
  | "no-match"
  | "error"
  | "not-ready";

export interface EmptyTranscriptProps {
  readonly variant: EmptyTranscriptVariant;
  /** Shown only for "error" variant. */
  readonly errorMessage?: string | null;
  /** Shown only for "no-match" variant — current search query. */
  readonly searchQuery?: string;
  /** Called when user clicks "Try again" / "Retry". */
  readonly onRetry?: () => void;
  /** Called when user clicks "Clear search". */
  readonly onClear?: () => void;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Config per variant
// ---------------------------------------------------------------------------

interface VariantConfig {
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  title: string;
  description: string;
}

const VARIANT_CONFIG: Record<EmptyTranscriptVariant, VariantConfig> = {
  empty: {
    icon: FileX,
    iconBg: "bg-slate-100",
    iconColor: "text-slate-400",
    title: "No transcript available",
    description:
      "This meeting does not have a transcript yet. Upload an audio or video file and wait for processing to complete.",
  },
  "no-match": {
    icon: SearchX,
    iconBg: "bg-amber-50",
    iconColor: "text-amber-500",
    title: "No results found",
    description:
      "No segments match your current search or filters. Try a different keyword or remove the active filters.",
  },
  error: {
    icon: AlertCircle,
    iconBg: "bg-red-50",
    iconColor: "text-red-500",
    title: "Failed to load transcript",
    description:
      "Something went wrong while loading the transcript. Please check your connection and try again.",
  },
  "not-ready": {
    icon: Loader2,
    iconBg: "bg-indigo-50",
    iconColor: "text-indigo-500",
    title: "Transcript is being processed",
    description:
      "Your meeting is still being transcribed. This usually takes a few minutes. Refresh the page once processing is complete.",
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function EmptyTranscript({
  variant,
  errorMessage,
  searchQuery,
  onRetry,
  onClear,
  className,
}: EmptyTranscriptProps) {
  const config = VARIANT_CONFIG[variant];
  const Icon = config.icon;
  const isSpinning = variant === "not-ready";

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center justify-center gap-5 rounded-2xl",
        "border border-dashed border-slate-200 bg-white px-6 py-16 text-center",
        "shadow-sm",
        className
      )}
    >
      {/* Icon */}
      <div
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-2xl",
          config.iconBg
        )}
        aria-hidden="true"
      >
        <Icon
          className={cn(
            "h-7 w-7",
            config.iconColor,
            isSpinning && "animate-spin"
          )}
        />
      </div>

      {/* Text */}
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold text-slate-800">
          {config.title}
        </h3>
        <p className="text-sm leading-relaxed text-slate-500">
          {variant === "no-match" && searchQuery
            ? `No segments contain "${searchQuery}". Try a different keyword or clear your filters.`
            : errorMessage && variant === "error"
              ? errorMessage
              : config.description}
        </p>
      </div>

      {/* Actions */}
      {(onRetry || onClear) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onClear && variant === "no-match" && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClear}
              className="border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              Clear filters
            </Button>
          )}
          {onRetry && (variant === "error" || variant === "not-ready") && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
