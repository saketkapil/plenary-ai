"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface LoadingSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "shimmer" | "pulse";
}

function LoadingSkeleton({
  className,
  variant = "shimmer",
  ...props
}: LoadingSkeletonProps) {
  return (
    <div
      data-slot="loading-skeleton"
      className={cn(
        "relative overflow-hidden rounded-md bg-slate-800/40 dark:bg-slate-800/50",
        variant === "shimmer" &&
          "after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_2s_infinite] after:bg-gradient-to-r after:from-transparent after:via-white/10 dark:after:via-white/5 after:to-transparent",
        variant === "pulse" && "animate-pulse",
        className
      )}
      {...props}
    />
  );
}

interface SkeletonTextProps extends React.HTMLAttributes<HTMLDivElement> {
  lines?: number;
  gap?: string;
}

function SkeletonText({
  lines = 3,
  gap = "gap-2.5",
  className,
  ...props
}: SkeletonTextProps) {
  const widths = ["w-full", "w-11/12", "w-4/5", "w-3/4", "w-2/3"];

  return (
    <div className={cn("flex flex-col", gap, className)} {...props}>
      {Array.from({ length: lines }).map((_, i) => (
        <LoadingSkeleton
          key={i}
          className={cn(
            "h-4 rounded",
            widths[i % widths.length]
          )}
        />
      ))}
    </div>
  );
}

function SkeletonAvatar({
  size = "md",
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-12 w-12",
    xl: "h-16 w-16",
  };

  return (
    <LoadingSkeleton
      className={cn("rounded-full flex-shrink-0", sizeClasses[size], className)}
      {...props}
    />
  );
}

function SkeletonCard({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-800/80 bg-slate-900/40 p-6 backdrop-blur-sm space-y-4",
        className
      )}
      {...props}
    >
      <div className="flex items-center gap-3">
        <SkeletonAvatar size="md" />
        <div className="space-y-1.5 flex-1">
          <LoadingSkeleton className="h-4 w-1/3 rounded" />
          <LoadingSkeleton className="h-3 w-1/4 rounded" />
        </div>
      </div>
      <SkeletonText lines={3} />
      <div className="flex items-center justify-between pt-2">
        <LoadingSkeleton className="h-6 w-20 rounded-full" />
        <LoadingSkeleton className="h-8 w-24 rounded-lg" />
      </div>
    </div>
  );
}

function SkeletonStatCard({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm space-y-3",
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-between">
        <LoadingSkeleton className="h-3.5 w-24 rounded" />
        <LoadingSkeleton className="h-8 w-8 rounded-lg" />
      </div>
      <LoadingSkeleton className="h-8 w-32 rounded" />
      <div className="flex items-center gap-2">
        <LoadingSkeleton className="h-4 w-14 rounded-full" />
        <LoadingSkeleton className="h-3 w-28 rounded" />
      </div>
    </div>
  );
}

function SkeletonMeetingCard({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm space-y-4",
        className
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 flex-1">
          <LoadingSkeleton className="h-5 w-3/5 rounded" />
          <div className="flex items-center gap-3">
            <LoadingSkeleton className="h-3.5 w-24 rounded" />
            <LoadingSkeleton className="h-3.5 w-16 rounded" />
          </div>
        </div>
        <LoadingSkeleton className="h-6 w-20 rounded-full" />
      </div>
      <LoadingSkeleton className="h-3 w-full rounded" />
      <div className="flex items-center justify-between pt-2 border-t border-slate-800/50">
        <div className="flex -space-x-2">
          <LoadingSkeleton className="h-7 w-7 rounded-full border-2 border-slate-900" />
          <LoadingSkeleton className="h-7 w-7 rounded-full border-2 border-slate-900" />
          <LoadingSkeleton className="h-7 w-7 rounded-full border-2 border-slate-900" />
        </div>
        <LoadingSkeleton className="h-7 w-20 rounded-md" />
      </div>
    </div>
  );
}

function SkeletonTableRow({
  columns = 4,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { columns?: number }) {
  return (
    <div
      className={cn(
        "flex items-center gap-4 py-3.5 px-4 border-b border-slate-800/50",
        className
      )}
      {...props}
    >
      {Array.from({ length: columns }).map((_, i) => (
        <LoadingSkeleton
          key={i}
          className={cn(
            "h-4 rounded",
            i === 0 ? "w-2/5" : "flex-1"
          )}
        />
      ))}
    </div>
  );
}

export {
  LoadingSkeleton,
  SkeletonText,
  SkeletonAvatar,
  SkeletonCard,
  SkeletonStatCard,
  SkeletonMeetingCard,
  SkeletonTableRow,
};
