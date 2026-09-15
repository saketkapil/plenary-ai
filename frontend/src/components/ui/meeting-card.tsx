"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { Calendar, Clock, Users, ArrowUpRight, Sparkles, FileAudio, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { MeetingStatusBadge } from "./badge-variants";

export interface MeetingCardProps extends Omit<HTMLMotionProps<"div">, "children" | "id"> {
  id: number | string;
  title: string;
  date?: string;
  duration?: number | string | null;
  status: string;
  progress?: number;
  attendeesCount?: number;
  speakers?: string[];
  summaryPreview?: string;
  tags?: string[];
  onClick?: () => void;
  onView?: () => void;
  onDelete?: () => void;
  children?: React.ReactNode;
}

function formatDuration(seconds: number | string | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  if (typeof seconds === "string") return seconds;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hours}h ${remMins}m`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export const MeetingCard = React.forwardRef<HTMLDivElement, MeetingCardProps>(
  (
    {
      id,
      title,
      date,
      duration,
      status,
      progress,
      attendeesCount,
      speakers = [],
      summaryPreview,
      tags = [],
      onClick,
      onView,
      onDelete,
      className,
      children,
      ...props
    },
    ref
  ) => {
    const formattedDate = formatDate(date);
    const formattedDuration = formatDuration(duration);

    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ y: -4, scale: 1.01, transition: { duration: 0.2 } }}
        transition={{ duration: 0.3 }}
        onClick={onClick}
        className={cn(
          "group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 backdrop-blur-md transition-all duration-300 hover:border-purple-500/40 hover:shadow-[0_8px_32px_rgba(31,35,70,0.08)] cursor-pointer shadow-sm",
          className
        )}
        {...props}
      >
        {/* Subtle top inner highlight for depth */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.8)] dark:via-[rgba(255,255,255,0.1)] to-transparent opacity-50" />

        {/* Top Header: Icon, Details, Badge */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Semantic Icon Container */}
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-muted)] group-hover:text-[var(--color-brand-primary)] group-hover:border-[var(--border-color)] group-hover:bg-[rgba(124,58,237,0.05)] transition-colors duration-200">
              <FileAudio className="h-4 w-4" />
            </div>
            
            {/* Title & Date Column */}
            <div className="flex flex-col gap-0.5 min-w-0">
              <h4 className="font-bold text-[13px] text-[var(--text-primary)] tracking-tight truncate group-hover:text-[var(--color-brand-primary)] transition-colors">
                {title}
              </h4>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] font-medium">
                {formattedDate && <span>{formattedDate}</span>}
                {formattedDate && duration !== undefined && duration !== null && <span>•</span>}
                {duration !== undefined && duration !== null && <span>{formattedDuration}</span>}
              </div>
            </div>
          </div>

          <MeetingStatusBadge status={status} size="sm" />
        </div>

        {/* Progress bar for ongoing processing */}
        {status &&
          ["processing", "transcribing", "diarizing", "embedding", "chunking", "ocr_processing"].includes(
            status.toLowerCase()
          ) && (
            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-amber-500">
                <span>Processing...</span>
                <span>{progress || 10}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                  style={{ width: `${Math.max(progress || 10, 8)}%` }}
                />
              </div>
            </div>
          )}

        {/* Bottom Metadata & Footer */}
        <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
            <span>Transcript</span>
            <span className="text-[var(--border-subtle)]">•</span>
            <span>Summary</span>
            <span className="text-[var(--border-subtle)]">•</span>
            <span>Insights</span>
          </div>

          <div className="flex items-center gap-1 font-semibold text-[var(--color-brand-primary)] opacity-0 group-hover:opacity-100 transition-all duration-200 translate-x-0 group-hover:translate-x-0.5">
            <span className="text-[11px]">View</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {children}
      </motion.div>
    );
  }
);

MeetingCard.displayName = "MeetingCard";
