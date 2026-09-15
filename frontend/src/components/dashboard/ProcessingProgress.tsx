"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Loader2, ChevronRight, Activity, ArrowUpRight } from "lucide-react";
import { Meeting } from "@/types";
import { MeetingStatusBadge } from "@/components/ui/badge-variants";
import { BlurFade } from "@/components/ui/blur-fade";

interface ProcessingProgressProps {
  processingMeetings: Meeting[];
}

export default function ProcessingProgress({ processingMeetings }: ProcessingProgressProps) {
  const router = useRouter();

  if (!processingMeetings || processingMeetings.length === 0) return null;

  return (
    <BlurFade delay={0.1} inView={false}>
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-amber-950/10 p-5 sm:p-6 backdrop-blur-md mb-8 shadow-sm">
        {/* Ambient background glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-36 w-36 rounded-full bg-amber-500/10 blur-3xl" />

        {/* Section Header */}
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
            <div>
              <h3 className="font-bold font-serif text-[var(--text-primary)] text-sm sm:text-base flex items-center gap-2">
                Active Processing Pipeline
                <span className="inline-flex items-center justify-center rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-mono font-bold text-amber-500">
                  {processingMeetings.length}
                </span>
              </h3>
            </div>
          </div>

          <button
            onClick={() => router.push("/meetings?status=processing")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors"
          >
            <span>View All</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Processing list */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {processingMeetings.map((item) => {
            const progressPercent = Math.max(item.progress || 0, 8);

            return (
              <div
                key={item.id}
                onClick={() => router.push(`/meetings/${item.id}`)}
                className="group relative flex flex-col justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 transition-all duration-200 hover:border-amber-500/40 hover:bg-amber-500/5 cursor-pointer shadow-sm"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-sm text-[var(--text-primary)] truncate group-hover:text-amber-400 transition-colors">
                      {item.title}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Stage: <span className="capitalize font-semibold text-[var(--text-primary)]">{item.status.replace(/_/g, " ")}</span>
                    </p>
                  </div>
                  <MeetingStatusBadge status={item.status} size="sm" pulse />
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5 mt-auto">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Activity className="h-3 w-3 text-amber-400" />
                      Analyzing Audio & Extracting Diarization...
                    </span>
                    <span className="font-bold text-amber-400">{item.progress || 0}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Click indicator */}
                <div className="mt-3 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]">
                  <span>Click to view live stream</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </BlurFade>
  );
}
