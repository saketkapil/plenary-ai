/**
 * components/decisions/DecisionConfidenceBadge.tsx
 *
 * Displays a decision type badge with icon and colour — used in
 * DecisionCard and DecisionFilters.
 *
 * Pure presentation, no hooks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Lightbulb,
  Handshake,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { DECISION_TYPE_CONFIG } from "@/types/decision";
import type { DecisionType } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Icon map
// ---------------------------------------------------------------------------

const TYPE_ICONS: Record<DecisionType, React.ElementType> = {
  decision: Lightbulb,
  agreement: Handshake,
  conclusion: CheckCircle2,
  approval: ThumbsUp,
  rejection: ThumbsDown,
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecisionConfidenceBadgeProps {
  readonly type: DecisionType;
  readonly size?: "sm" | "md";
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function DecisionConfidenceBadge({
  type,
  size = "md",
  className,
}: DecisionConfidenceBadgeProps) {
  const config = DECISION_TYPE_CONFIG[type];
  const Icon = TYPE_ICONS[type];

  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        size === "sm" ? "px-2 py-0 text-[10px]" : "px-2.5 py-0.5 text-xs",
        config.colorClass,
        className
      )}
    >
      <Icon
        className={cn(size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3")}
        aria-hidden="true"
      />
      {config.label}
    </Badge>
  );
}
