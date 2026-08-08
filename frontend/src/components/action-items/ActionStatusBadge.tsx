/**
 * components/action-items/ActionStatusBadge.tsx
 *
 * Status badge for action items.
 * Pure presentation — no hooks, no service calls.
 */

import React from "react";
import { Clock, Loader2, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionItemStatus } from "@/types/action-item";
import { STATUS_LABELS } from "@/types/action-item";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionStatusBadgeProps {
  readonly status: ActionItemStatus;
  readonly size?: "sm" | "md";
  readonly showIcon?: boolean;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

interface StatusConfig {
  badge: string;
  icon: React.ReactNode;
  animate?: boolean;
}

function getStatusConfig(size: "sm" | "md"): Readonly<Record<ActionItemStatus, StatusConfig>> {
  const iconCls = size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5";
  return {
    open: {
      badge:
        "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
      icon: <Clock className={iconCls} aria-hidden="true" />,
    },
    in_progress: {
      badge:
        "bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800",
      icon: <Loader2 className={cn(iconCls, "animate-spin")} aria-hidden="true" />,
      animate: true,
    },
    done: {
      badge:
        "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
      icon: <CheckCircle2 className={iconCls} aria-hidden="true" />,
    },
  };
}

const SIZE_CLASSES = {
  sm: "px-2 py-0.5 text-[10px] font-semibold gap-1",
  md: "px-2.5 py-1 text-xs font-semibold gap-1.5",
} as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ActionStatusBadge({
  status,
  size = "md",
  showIcon = true,
  className,
}: ActionStatusBadgeProps) {
  const config = getStatusConfig(size)[status];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full",
        SIZE_CLASSES[size],
        config.badge,
        className
      )}
      aria-label={`Status: ${STATUS_LABELS[status]}`}
    >
      {showIcon && config.icon}
      {STATUS_LABELS[status]}
    </span>
  );
}
