/**
 * components/chat/CitationCard.tsx
 *
 * Renders a list of citation cards for an assistant message.
 * Each card shows speaker, timestamp, confidence score.
 * Cards are expandable to reveal a preview of the source chunk.
 *
 * Pure presentation — no hooks.
 */

"use client";

import React, { useState, memo } from "react";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronUp, User, Clock, BarChart2, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ChatSource } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CitationCardListProps {
  readonly sources: readonly ChatSource[];
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTimestamp(seconds: number | null): string {
  if (seconds === null) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function confidenceLabel(score: number): { label: string; cls: string } {
  if (score >= 0.8) return { label: "High", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (score >= 0.5) return { label: "Medium", cls: "bg-amber-50 text-amber-700 border-amber-200" };
  return { label: "Low", cls: "bg-slate-100 text-slate-500 border-slate-200" };
}

// ---------------------------------------------------------------------------
// Single card (memoised)
// ---------------------------------------------------------------------------

interface SingleCardProps {
  readonly source: ChatSource;
  readonly index: number;
}

const SingleCard = memo(function SingleCard({ source, index }: SingleCardProps) {
  const [open, setOpen] = useState(false);
  const conf = confidenceLabel(source.score);

  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-sm",
        "transition-all duration-200",
        open && "border-indigo-200 shadow-indigo-50"
      )}
    >
      {/* Header row — always visible */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Citation ${index + 1} — click to ${open ? "collapse" : "expand"}`}
        className={cn(
          "flex w-full items-center gap-3 px-3 py-2.5 text-left",
          "hover:bg-slate-50 rounded-xl transition-colors",
          open && "rounded-b-none bg-slate-50/60"
        )}
      >
        {/* Index badge */}
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">
          {index + 1}
        </span>

        {/* Speaker */}
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <User className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate text-xs font-medium text-slate-700">
            {source.speaker ?? "Unknown speaker"}
          </span>
        </div>

        {/* Timestamp */}
        {source.start_time !== null && (
          <div className="flex items-center gap-1 shrink-0">
            <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
            <span className="font-mono text-[10px] text-slate-500">
              {formatTimestamp(source.start_time)}
              {source.end_time !== null && (
                <> – {formatTimestamp(source.end_time)}</>
              )}
            </span>
          </div>
        )}

        {/* Confidence badge */}
        <Badge
          variant="outline"
          className={cn("shrink-0 rounded-full border text-[10px] font-semibold px-2 py-0", conf.cls)}
        >
          {conf.label}
        </Badge>

        {/* Score */}
        <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums w-8 text-right">
          {Math.round(source.score * 100)}%
        </span>

        {/* Chevron */}
        <span className="shrink-0 text-slate-400">
          {open
            ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          }
        </span>
      </button>

      {/* Expanded detail row */}
      {open && (
        <div className="border-t border-slate-100 px-3 py-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <BarChart2 className="h-3 w-3 text-indigo-400" aria-hidden="true" />
            <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">
              Relevance Score
            </span>
          </div>
          {/* Mini progress bar */}
          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                source.score >= 0.8 ? "bg-emerald-400" :
                source.score >= 0.5 ? "bg-amber-400" : "bg-slate-300"
              )}
              style={{ width: `${Math.round(source.score * 100)}%` }}
              aria-hidden="true"
            />
          </div>
          <p className="text-[10px] text-slate-400 tabular-nums">
            Score: {source.score.toFixed(3)} · Rank #{index + 1}
          </p>
        </div>
      )}
    </div>
  );
});

// ---------------------------------------------------------------------------
// Card list component
// ---------------------------------------------------------------------------

function CitationCardListInner({ sources, className }: CitationCardListProps) {
  const [allOpen, setAllOpen] = useState(false);

  if (sources.length === 0) return null;

  // Sort by score descending, cap at 5
  const sorted = [...sources]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return (
    <div className={cn("mt-3 space-y-1.5", className)}>
      {/* Section header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <BookOpen className="h-3 w-3 text-indigo-400" aria-hidden="true" />
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
            Sources · {sources.length} chunk{sources.length !== 1 ? "s" : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAllOpen((v) => !v)}
          className="text-[10px] text-indigo-500 hover:text-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded"
          aria-label={allOpen ? "Collapse all citations" : "Expand all citations"}
        >
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      {/* Individual cards */}
      <div className={cn(allOpen ? "space-y-1.5" : "space-y-1")}>
        {sorted.map((src, i) => (
          <SingleCard key={i} source={src} index={i} />
        ))}
      </div>

      {sources.length > 5 && (
        <p className="text-[10px] text-slate-400 text-center pt-0.5">
          +{sources.length - 5} more sources not shown
        </p>
      )}
    </div>
  );
}

const CitationCardList = memo(CitationCardListInner);
CitationCardList.displayName = "CitationCardList";
export default CitationCardList;
