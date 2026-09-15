"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border border-transparent bg-purple-600 text-white shadow hover:bg-purple-700",
        secondary:
          "border border-transparent bg-slate-800 text-slate-300 hover:bg-slate-700",
        outline:
          "border border-slate-700 text-slate-300 hover:border-slate-600",
        ghost:
          "text-slate-400 hover:bg-slate-800 hover:text-slate-200",
        // Meeting status variants
        completed:
          "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 dark:text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.15)]",
        processing:
          "border border-amber-500/30 bg-amber-500/10 text-amber-400 dark:text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.15)]",
        failed:
          "border border-rose-500/30 bg-rose-500/10 text-rose-400 dark:text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.15)]",
        uploaded:
          "border border-blue-500/30 bg-blue-500/10 text-blue-400 dark:text-blue-300 shadow-[0_0_12px_rgba(59,130,246,0.15)]",
        queued:
          "border border-purple-500/30 bg-purple-500/10 text-purple-400 dark:text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.15)]",
        transcribing:
          "border border-indigo-500/30 bg-indigo-500/10 text-indigo-400 dark:text-indigo-300",
        summarizing:
          "border border-violet-500/30 bg-violet-500/10 text-violet-400 dark:text-violet-300",
        // Priority variants
        priorityHigh:
          "border border-rose-500/30 bg-rose-500/15 text-rose-300 font-bold",
        priorityMedium:
          "border border-amber-500/30 bg-amber-500/15 text-amber-300 font-bold",
        priorityLow:
          "border border-slate-700 bg-slate-800/80 text-slate-300",
        // Sentiment variants
        sentimentPositive:
          "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
        sentimentNeutral:
          "border border-slate-700 bg-slate-800/50 text-slate-400",
        sentimentNegative:
          "border border-rose-500/30 bg-rose-500/10 text-rose-400",
        sentimentMixed:
          "border border-purple-500/30 bg-purple-500/10 text-purple-400",
      },
      size: {
        sm: "px-2 py-0.5 text-[10px]",
        default: "px-2.5 py-0.5 text-xs",
        lg: "px-3 py-1 text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
  pulse?: boolean;
  icon?: React.ReactNode;
}

function Badge({
  className,
  variant,
  size,
  dot = false,
  pulse = false,
  icon,
  children,
  ...props
}: BadgeProps) {
  const isProcessingState =
    variant === "processing" ||
    variant === "transcribing" ||
    variant === "summarizing" ||
    variant === "queued" ||
    pulse;

  const dotColors: Partial<Record<NonNullable<VariantProps<typeof badgeVariants>["variant"]>, string>> = {
    completed: "bg-emerald-400",
    processing: "bg-amber-400",
    failed: "bg-rose-400",
    uploaded: "bg-blue-400",
    queued: "bg-purple-400",
    transcribing: "bg-indigo-400",
    summarizing: "bg-violet-400",
    priorityHigh: "bg-rose-400",
    priorityMedium: "bg-amber-400",
    priorityLow: "bg-slate-400",
    sentimentPositive: "bg-emerald-400",
    sentimentNeutral: "bg-slate-400",
    sentimentNegative: "bg-rose-400",
    sentimentMixed: "bg-purple-400",
  };

  const activeDotColor = variant ? dotColors[variant] || "bg-current" : "bg-current";

  return (
    <div
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    >
      {(dot || isProcessingState) && (
        <span className="relative flex h-1.5 w-1.5">
          {isProcessingState && (
            <span
              className={cn(
                "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                activeDotColor
              )}
            />
          )}
          <span
            className={cn(
              "relative inline-flex h-1.5 w-1.5 rounded-full",
              activeDotColor
            )}
          />
        </span>
      )}
      {icon && <span className="mr-0.5">{icon}</span>}
      {children}
    </div>
  );
}

// Quick helper for meeting status badges
export function MeetingStatusBadge({
  status,
  size,
  dot,
  pulse,
  className,
}: {
  status: string;
  size?: "sm" | "default" | "lg";
  dot?: boolean;
  pulse?: boolean;
  className?: string;
}) {
  const normalized = status.toLowerCase();

  switch (normalized) {
    case "completed":
    case "summary_ready":
    case "embedding_complete":
      return (
        <Badge variant="completed" size={size} dot={dot ?? true} pulse={pulse} className={className}>
          Completed
        </Badge>
      );
    case "processing":
    case "chunking":
    case "embedding":
    case "ocr_processing":
      return (
        <Badge variant="processing" size={size} pulse={pulse ?? true} dot={dot} className={className}>
          Processing
        </Badge>
      );
    case "transcribing":
      return (
        <Badge variant="transcribing" size={size} pulse={pulse ?? true} dot={dot} className={className}>
          Transcribing
        </Badge>
      );
    case "summarizing":
      return (
        <Badge variant="summarizing" size={size} pulse={pulse ?? true} dot={dot} className={className}>
          Summarizing
        </Badge>
      );
    case "queued":
      return (
        <Badge variant="queued" size={size} pulse={pulse ?? true} dot={dot} className={className}>
          Queued
        </Badge>
      );
    case "uploaded":
      return (
        <Badge variant="uploaded" size={size} dot={dot ?? true} pulse={pulse} className={className}>
          Uploaded
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="failed" size={size} dot={dot ?? true} pulse={pulse} className={className}>
          Failed
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" size={size} dot={dot} pulse={pulse} className={className}>
          {status}
        </Badge>
      );
  }
}

export { Badge, badgeVariants };
