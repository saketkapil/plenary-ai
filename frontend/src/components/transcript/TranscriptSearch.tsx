/**
 * components/transcript/TranscriptSearch.tsx
 *
 * Instant full-text search bar for the transcript viewer.
 *
 * Features:
 *   - Controlled input — caller owns query state via hook
 *   - Match count display  (e.g. "3 of 12")
 *   - Prev / Next navigation buttons
 *   - Clear button
 *   - Keyboard: Enter → next match, Shift+Enter → prev match, Escape → clear
 */

import React, { useRef } from "react";
import { Search, X, ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptSearchProps {
  readonly value: string;
  readonly onChange: (query: string) => void;
  readonly matchCount: number;
  readonly activeMatchIndex: number;
  readonly onNext: () => void;
  readonly onPrev: () => void;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TranscriptSearch({
  value,
  onChange,
  matchCount,
  activeMatchIndex,
  onNext,
  onPrev,
  className,
}: TranscriptSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcuts on the input
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      onChange("");
      inputRef.current?.blur();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      e.shiftKey ? onPrev() : onNext();
    }
  };

  const hasQuery = value.trim().length > 0;
  const hasMatches = matchCount > 0;

  return (
    <div
      role="search"
      aria-label="Search transcript"
      className={cn("relative flex items-center", className)}
    >
      {/* Search icon */}
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
        aria-hidden="true"
      />

      {/* Input */}
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search transcript… (Enter to navigate)"
        aria-label="Search transcript"
        aria-activedescendant={
          hasMatches ? `segment-match-${activeMatchIndex}` : undefined
        }
        className={cn(
          "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10",
          "text-sm text-slate-800 placeholder-slate-400 shadow-sm",
          "transition-colors duration-150",
          "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
          hasQuery ? "pr-32" : "pr-4"
        )}
      />

      {/* Right side: match count + navigation + clear */}
      {hasQuery && (
        <div className="absolute right-2 flex items-center gap-1">
          {/* Match count */}
          <span
            aria-live="polite"
            aria-atomic="true"
            className={cn(
              "rounded-md px-2 py-0.5 text-xs font-medium tabular-nums",
              hasMatches
                ? "bg-indigo-50 text-indigo-700"
                : "bg-slate-100 text-slate-400"
            )}
          >
            {hasMatches
              ? `${activeMatchIndex + 1} / ${matchCount}`
              : "No results"}
          </span>

          {/* Prev */}
          <button
            type="button"
            onClick={onPrev}
            disabled={!hasMatches}
            aria-label="Previous match (Shift+Enter)"
            title="Previous match (Shift+Enter)"
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-md transition-colors",
              "text-slate-400 hover:bg-slate-100 hover:text-slate-600",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
              "disabled:pointer-events-none disabled:opacity-30"
            )}
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>

          {/* Next */}
          <button
            type="button"
            onClick={onNext}
            disabled={!hasMatches}
            aria-label="Next match (Enter)"
            title="Next match (Enter)"
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-md transition-colors",
              "text-slate-400 hover:bg-slate-100 hover:text-slate-600",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
              "disabled:pointer-events-none disabled:opacity-30"
            )}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {/* Clear */}
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear search"
            title="Clear search (Escape)"
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-md transition-colors",
              "text-slate-400 hover:bg-red-50 hover:text-red-500",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            )}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
