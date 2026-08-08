/**
 * components/action-items/ActionSearch.tsx
 *
 * Full-text search bar for the Action Center.
 * Searches task text, assignee, and category.
 *
 * Pure presentation — caller owns state via hook.
 */

import React, { useRef } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionSearchProps {
  readonly value: string;
  readonly onChange: (query: string) => void;
  readonly resultCount: number;
  readonly totalCount: number;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ActionSearch({
  value,
  onChange,
  resultCount,
  totalCount,
  className,
}: ActionSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      onChange("");
      inputRef.current?.blur();
    }
  };

  const hasQuery = value.trim().length > 0;
  const isFiltered = resultCount !== totalCount;

  return (
    <div
      role="search"
      aria-label="Search action items"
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
        placeholder="Search tasks, assignees, categories…"
        aria-label="Search action items"
        className={cn(
          "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10",
          "text-sm text-slate-800 placeholder-slate-400 shadow-sm",
          "transition-colors duration-150",
          "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
          hasQuery ? "pr-28" : "pr-4"
        )}
      />

      {/* Right side: result count + clear */}
      {hasQuery && (
        <div className="absolute right-2 flex items-center gap-1.5">
          {/* Match count */}
          <span
            aria-live="polite"
            aria-atomic="true"
            className={cn(
              "rounded-md px-2 py-0.5 text-xs font-medium tabular-nums",
              isFiltered
                ? "bg-indigo-50 text-indigo-700"
                : "bg-slate-100 text-slate-500"
            )}
          >
            {resultCount} of {totalCount}
          </span>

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
