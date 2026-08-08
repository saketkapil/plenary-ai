/**
 * components/action-items/ActionPriorityBadge.tsx
 *
 * Priority badge for action items.
 * Pure presentation — no hooks, no service calls.
 */

import React from "react";
import { cn } from "@/lib/utils";
import type { ActionItemPriority } from "@/types/action-item";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionPriorityBadgeProps {
  readonly priority: ActionItemPriority;
  readonly size?: "sm" | "md";
  readonly showIcon?: boolean;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const PRIORITY_CONFIG: Readonly<
  Record<
    ActionItemPriority,
    { label: string; dot: string; badge: string; icon: string }
  >
> = {
  critical: {
    label: "Critical",
    dot: "bg-red-500",
    badge:
      "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800",
    icon: "●",
  },
  high: {
    label: "High",
    dot: "bg-orange-500",
    badge:
      "bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800",
    icon: "▲",
  },
  medium: {
    label: "Medium",
    dot: "bg-amber-400",
    badge:
      "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
    icon: "■",
  },
  low: {
    label: "Low",
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
    icon: "▼",
  },
} as const;

const SIZE_CLASSES = {
  sm: "px-2 py-0.5 text-[10px] font-semibold gap-1",
  md: "px-2.5 py-1 text-xs font-semibold gap-1.5",
} as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ActionPriorityBadge({
  priority,
  size = "md",
  showIcon = true,
  className,
}: ActionPriorityBadgeProps) {
  const config = PRIORITY_CONFIG[priority];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full",
        SIZE_CLASSES[size],
        config.badge,
        className
      )}
      aria-label={`Priority: ${config.label}`}
    >
      {showIcon && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", config.dot)}
          aria-hidden="true"
        />
      )}
      {config.label}
    </span>
  );
}
