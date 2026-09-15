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
          "group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl transition-all duration-200 hover:border-amber-500/40 hover:shadow-lg cursor-pointer shadow-sm",
          className
        )}
        {...props}
      >
        {/* Subtle top inner highlight for depth */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/25 to-transparent opacity-60" />

        {/* Top Header: Icon, Details, Badge */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Semantic Icon Container */}
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-muted)] group-hover:text-amber-600 dark:group-hover:text-amber-400 group-hover:border-amber-500/35 group-hover:bg-amber-500/10 transition-colors duration-200">
              <FileAudio className="h-4 w-4" />
            </div>
            
            {/* Title & Date Column */}
            <div className="flex flex-col gap-0.5 min-w-0">
              <h4 className="font-semibold text-sm text-[var(--text-primary)] tracking-tight truncate group-hover:text-[#9b2c2c] dark:group-hover:text-amber-300 transition-colors">
                {title}
              </h4>
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-medium">
                {formattedDate && <span>{formattedDate}</span>}
                {formattedDate && duration !== undefined && duration !== null && <span>•</span>}
                {duration !== undefined && duration !== null && <span className="font-mono text-amber-700 dark:text-amber-300/80">{formattedDuration}</span>}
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
              <div className="flex justify-between text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <span>Processing AI Pipeline...</span>
                <span className="font-mono">{progress || 10}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden border border-amber-500/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#d97706] transition-all duration-500"
                  style={{ width: `${Math.max(progress || 10, 8)}%` }}
                />
              </div>
            </div>
          )}

        {/* Bottom Metadata & Footer */}
        <div className="mt-3.5 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300/90 border border-amber-500/20 text-[10px] font-semibold">Transcript</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300/90 border border-amber-500/20 text-[10px] font-semibold">Summary</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300/90 border border-amber-500/20 text-[10px] font-semibold">Insights</span>
          </div>

          <div className="flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 opacity-0 group-hover:opacity-100 transition-all duration-200 translate-x-0 group-hover:translate-x-0.5">
            <span className="text-[11px]">View Details</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {children}
      </motion.div>
    );
  }
);

MeetingCard.displayName = "MeetingCard";
