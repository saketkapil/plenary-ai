/**
 * components/search/EmptySearch.tsx
 * Empty / no-results / error states for Global Search. Pure presentation.
 */
import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Search, SearchX, AlertCircle, RefreshCw } from "lucide-react";
import { EXAMPLE_SEARCHES } from "@/types/search";

export type EmptySearchVariant = "idle" | "no-results" | "error";

export interface EmptySearchProps {
  readonly variant: EmptySearchVariant;
  readonly query?: string;
  readonly errorMessage?: string | null;
  readonly onRetry?: () => void;
  readonly onExampleClick?: (q: string) => void;
}

const CONFIGS = {
  idle: {
    Icon: Search, iconBg: "bg-indigo-50", iconColor: "text-indigo-400",
    title: "Search across your meetings",
    description: "Find decisions, action items, transcripts and more from all your meetings.",
  },
  "no-results": {
    Icon: SearchX, iconBg: "bg-slate-100", iconColor: "text-slate-400",
    title: "No results found",
    description: "Try a different search term, or check the spelling.",
  },
  error: {
    Icon: AlertCircle, iconBg: "bg-red-50", iconColor: "text-red-400",
    title: "Search failed",
    description: "",
  },
} as const;

export default function EmptySearch({
  variant, query, errorMessage, onRetry, onExampleClick,
}: EmptySearchProps) {
  const cfg = CONFIGS[variant];
  const Icon = cfg.Icon;
  const desc = variant === "error" && errorMessage ? errorMessage : cfg.description;

  return (
    <div className="flex flex-col items-center gap-6 py-16 px-4 text-center">
      <div className={cn("flex h-16 w-16 items-center justify-center rounded-2xl", cfg.iconBg)} aria-hidden="true">
        <Icon className={cn("h-8 w-8", cfg.iconColor)} />
      </div>
      <div className="max-w-sm space-y-1.5">
        <h3 className="text-base font-semibold text-slate-800">{cfg.title}</h3>
        {desc && <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>}
        {variant === "no-results" && query && (
          <p className="text-xs text-slate-400">No matches for &ldquo;{query}&rdquo;</p>
        )}
      </div>
      {variant === "error" && onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="border-red-200 text-red-600 hover:bg-red-50">
          <RefreshCw className="mr-2 h-3.5 w-3.5" />Try again
        </Button>
      )}
      {variant === "idle" && onExampleClick && (
        <div className="w-full max-w-md">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-3">Try searching for</p>
          <div className="grid grid-cols-2 gap-2">
            {EXAMPLE_SEARCHES.map((s) => (
              <button key={s} type="button" onClick={() => onExampleClick(s)}
                className="group flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-sm text-slate-600 shadow-sm hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-indigo-500" aria-hidden="true" />
                <span className="leading-snug">{s}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
