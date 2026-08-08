/**
 * components/search/SearchBar.tsx
 * Large centered search input with keyboard shortcuts and clear button.
 */
"use client";

import React, { useRef, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Search, X, Loader2 } from "lucide-react";

export interface SearchBarProps {
  readonly value: string;
  readonly onChange: (q: string) => void;
  readonly isLoading?: boolean;
  readonly placeholder?: string;
  readonly autoFocus?: boolean;
  readonly className?: string;
}

export default function SearchBar({
  value, onChange, isLoading = false,
  placeholder = "Search meetings, decisions, actions, transcripts…",
  autoFocus = false, className,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") { onChange(""); inputRef.current?.blur(); }
  }, [onChange]);

  return (
    <div
      className={cn(
        "relative flex items-center",
        "rounded-2xl border border-slate-200 bg-white shadow-md",
        "focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100",
        "transition-all duration-150",
        className
      )}
      role="search"
      aria-label="Global search"
    >
      {/* Leading icon */}
      <div className="pl-5 pr-3 shrink-0" aria-hidden="true">
        {isLoading
          ? <Loader2 className="h-5 w-5 text-indigo-400 animate-spin" />
          : <Search className="h-5 w-5 text-slate-400" />
        }
      </div>

      {/* Input */}
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label="Search"
        className={cn(
          "flex-1 bg-transparent py-4 text-base text-slate-800 placeholder-slate-400",
          "focus:outline-none pr-4",
          value ? "pr-10" : "pr-5"
        )}
      />

      {/* Clear */}
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search"
          className="absolute right-4 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
