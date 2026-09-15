"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, RotateCcw, LayoutGrid, List, Sparkles } from "lucide-react";
import { Meeting } from "@/types";
import { MeetingCard } from "@/components/ui/meeting-card";
import { MeetingStatusBadge } from "@/components/ui/badge-variants";
import { BlurFade } from "@/components/ui/blur-fade";
import { Button } from "@/components/ui/button";

import { motion, AnimatePresence } from "motion/react";

interface RecentMeetingsProps {
  meetings: Meeting[];
  onRetry: (meetingId: number) => Promise<void>;
  retryingId?: number | null;
}

function formatDate(iso: string) {
  if (!iso) return "N/A";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function RecentMeetings({ meetings, onRetry, retryingId }: RecentMeetingsProps) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const recentList = [...meetings]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);

  return (
    <BlurFade delay={0.15} inView={false}>
      <div className="space-y-4">
        {/* Header with Title and View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-bold font-serif text-base sm:text-lg text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Recent Meetings
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Latest recordings and AI-generated intelligence across your workspace
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* View Mode Switcher with Animated Pill */}
            <div className="flex items-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] p-0.5 relative">
              <button
                onClick={() => setViewMode("grid")}
                className={`relative rounded-md p-1.5 transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
                title="Grid view"
              >
                {viewMode === "grid" && (
                  <motion.div
                    layoutId="recent-viewmode-pill"
                    className="absolute inset-0 rounded-md bg-gradient-to-r from-[#9b2c2c] to-[#b45309] shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  />
                )}
                <LayoutGrid className="h-3.5 w-3.5 relative z-10" />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`relative rounded-md p-1.5 transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
                title="List view"
              >
                {viewMode === "list" && (
                  <motion.div
                    layoutId="recent-viewmode-pill"
                    className="absolute inset-0 rounded-md bg-gradient-to-r from-[#9b2c2c] to-[#b45309] shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  />
                )}
                <List className="h-3.5 w-3.5 relative z-10" />
              </button>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/meetings")}
              className="gap-1 text-xs text-amber-600 dark:text-amber-400 hover:text-amber-500 hover:bg-amber-500/10 font-semibold"
            >
              <span>View All</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Content Section with Smooth Crossfade */}
        {recentList.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-12 text-center text-[var(--text-muted)] text-sm">
            No recent meetings available yet.
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {viewMode === "grid" ? (
              <motion.div
                key="recent-grid"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {recentList.map((meeting, index) => (
                  <BlurFade key={meeting.id} delay={0.04 * index} inView={false}>
                    <MeetingCard
                      id={meeting.id}
                      title={meeting.title}
                      date={meeting.created_at}
                      status={meeting.status}
                      progress={meeting.progress}
                      summaryPreview={meeting.description || undefined}
                      onClick={() => router.push(`/meetings/${meeting.id}`)}
                    >
                      {meeting.status?.toLowerCase() === "failed" && (
                        <div className="mt-3 pt-2 border-t border-rose-500/20 flex items-center justify-between">
                          <span className="text-xs text-rose-400">Processing failed</span>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 text-xs gap-1"
                            disabled={retryingId === meeting.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRetry(meeting.id);
                            }}
                          >
                            <RotateCcw className={`h-3 w-3 ${retryingId === meeting.id ? "animate-spin" : ""}`} />
                            {retryingId === meeting.id ? "Retrying..." : "Retry"}
                          </Button>
                        </div>
                      )}
                    </MeetingCard>
                  </BlurFade>
                ))}
              </motion.div>
            ) : (
              /* List / Table View */
              <motion.div
                key="recent-list"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-md shadow-sm"
              >
                <div className="divide-y divide-[var(--border-subtle)]">
                  {recentList.map((meeting) => (
                    <motion.div
                      key={meeting.id}
                      whileHover={{ x: 2 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => router.push(`/meetings/${meeting.id}`)}
                      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-colors hover:bg-amber-500/5 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-sm text-[var(--text-primary)] group-hover:text-amber-500 transition-colors truncate">
                            {meeting.title}
                          </h4>
                          <MeetingStatusBadge status={meeting.status} size="sm" />
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-1">
                          {meeting.description || `Created on ${formatDate(meeting.created_at)}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 self-end sm:self-auto text-xs text-[var(--text-muted)] font-mono">
                        <span>{formatDate(meeting.created_at)}</span>

                        {meeting.status?.toLowerCase() === "failed" ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 text-xs gap-1"
                            disabled={retryingId === meeting.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRetry(meeting.id);
                            }}
                          >
                            <RotateCcw className={`h-3 w-3 ${retryingId === meeting.id ? "animate-spin" : ""}`} />
                            {retryingId === meeting.id ? "Retrying..." : "Retry"}
                          </Button>
                        ) : (
                          <ChevronRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all" />
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </BlurFade>
  );
}
