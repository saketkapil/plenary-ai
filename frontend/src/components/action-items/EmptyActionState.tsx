/**
 * components/action-items/EmptyActionState.tsx
 *
 * Empty, error, and no-match states for the Action Center.
 * Pure presentation — no hooks, no service calls.
 */

import React from "react";
import {
  CheckCircle2,
  Search,
  AlertCircle,
  RefreshCw,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EmptyActionVariant = "empty" | "no-match" | "error" | "loading-error";

export interface EmptyActionStateProps {
  readonly variant: EmptyActionVariant;
  readonly errorMessage?: string | null;
  readonly onRetry?: () => void;
  readonly onClear?: () => void;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

interface VariantConfig {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionType?: "retry" | "clear";
}

function getConfig(
  variant: EmptyActionVariant,
  errorMessage?: string | null
): VariantConfig {
  switch (variant) {
    case "empty":
      return {
        icon: <ListChecks className="h-8 w-8 text-indigo-500" aria-hidden="true" />,
        iconBg: "bg-indigo-50",
        title: "No action items yet",
        description:
          "Run the AI intelligence pipeline on this meeting to automatically extract action items, tasks, and follow-ups.",
        actionLabel: "Refresh",
        actionType: "retry",
      };
    case "no-match":
      return {
        icon: <Search className="h-8 w-8 text-slate-400" aria-hidden="true" />,
        iconBg: "bg-slate-100",
        title: "No results found",
        description:
          "No action items match your current search or filter criteria. Try adjusting your filters or clearing the search.",
        actionLabel: "Clear filters",
        actionType: "clear",
      };
    case "error":
    case "loading-error":
      return {
        icon: <AlertCircle className="h-8 w-8 text-red-500" aria-hidden="true" />,
        iconBg: "bg-red-50",
        title: "Failed to load action items",
        description:
          errorMessage ||
          "Something went wrong while fetching action items. Please try again.",
        actionLabel: "Try again",
        actionType: "retry",
      };
    default:
      return {
        icon: <CheckCircle2 className="h-8 w-8 text-slate-400" aria-hidden="true" />,
        iconBg: "bg-slate-100",
        title: "Nothing here",
        description: "No action items to display.",
      };
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function EmptyActionState({
  variant,
  errorMessage,
  onRetry,
  onClear,
  className,
}: EmptyActionStateProps) {
  const config = getConfig(variant, errorMessage);

  const handleAction = () => {
    if (config.actionType === "retry") onRetry?.();
    if (config.actionType === "clear") onClear?.();
  };

  const showAction =
    config.actionLabel &&
    ((config.actionType === "retry" && onRetry) ||
      (config.actionType === "clear" && onClear));

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-5 rounded-xl border border-dashed",
        "border-slate-200 bg-white px-6 py-16 text-center",
        className
      )}
      role="status"
      aria-label={config.title}
    >
      {/* Illustration */}
      <div
        className={cn(
          "flex h-16 w-16 items-center justify-center rounded-2xl",
          config.iconBg
        )}
      >
        {config.icon}
      </div>

      {/* Text */}
      <div className="max-w-sm space-y-2">
        <h3 className="text-base font-semibold text-slate-900">
          {config.title}
        </h3>
        <p className="text-sm text-slate-500 leading-relaxed">
          {config.description}
        </p>
      </div>

      {/* Action button */}
      {showAction && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleAction}
          className={cn(
            "gap-2 border-slate-200 text-slate-600",
            "hover:bg-slate-50 hover:border-slate-300",
            variant === "error" || variant === "loading-error"
              ? "border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300"
              : ""
          )}
        >
          {(variant === "error" || variant === "loading-error") && (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {config.actionLabel}
        </Button>
      )}
    </div>
  );
}
