/**
 * components/search/SearchResult.tsx
 * Single search result card with type icon, title, preview, metadata. Memoised.
 */
"use client";

import React, { memo } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  CalendarDays, User, Clock, FileText,
  CheckSquare, Scale, MessageCircleQuestion,
  Lightbulb, ShieldAlert, Building2,
} from "lucide-react";
import SearchHighlights from "./SearchHighlights";
import { TYPE_LABELS } from "@/types/search";
import type { UnifiedSearchResult, SearchResultType } from "@/types/search";

// ---------------------------------------------------------------------------
// Type icon map
// ---------------------------------------------------------------------------

const TYPE_ICONS: Record<SearchResultType, React.ElementType> = {
  meeting:        Building2,
  transcript:     FileText,
  action_item:    CheckSquare,
  decision:       Scale,
  question:       MessageCircleQuestion,
  recommendation: Lightbulb,
  risk:           ShieldAlert,
};

const TYPE_COLORS: Record<SearchResultType, string> = {
  meeting:        "bg-indigo-50 text-indigo-600",
  transcript:     "bg-slate-100 text-slate-600",
  action_item:    "bg-emerald-50 text-emerald-600",
  decision:       "bg-amber-50 text-amber-600",
  question:       "bg-sky-50 text-sky-600",
  recommendation: "bg-violet-50 text-violet-600",
  risk:           "bg-red-50 text-red-600",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface SearchResultProps {
  readonly result: UnifiedSearchResult;
  readonly query: string;
}

function SearchResultInner({ result, query }: SearchResultProps) {
  const Icon = TYPE_ICONS[result.type];
  const colorCls = TYPE_COLORS[result.type];
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);

  return (
    <article
      className={cn(
        "group flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm",
        "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300",
        "cursor-default"
      )}
      aria-label={result.title}
    >
      {/* Type icon */}
      <div className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", colorCls)} aria-hidden="true">
        <Icon className="h-4 w-4" />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900 leading-snug">
            <SearchHighlights text={result.title} terms={terms} />
          </p>
          <Badge variant="outline" className="shrink-0 rounded-full border-slate-200 bg-slate-50 text-[10px] text-slate-500 px-2 py-0">
            {TYPE_LABELS[result.type]}
          </Badge>
        </div>

        {result.preview && (
          <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
            <SearchHighlights text={result.preview} terms={terms} />
          </p>
        )}

        {/* Footer metadata */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
          <span className="flex items-center gap-1 text-[10px] text-slate-400">
            <Building2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[140px]">{result.meeting_title}</span>
          </span>
          {result.speaker && (
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              <User className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              {result.speaker}
            </span>
          )}
          {result.formatted_time && (
            <span className="flex items-center gap-1 text-[10px] font-mono text-slate-400">
              <Clock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              {result.formatted_time}
            </span>
          )}
          {result.created_at && (
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              <CalendarDays className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              {new Date(result.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </span>
          )}
          {result.score !== null && (
            <span className="ml-auto text-[10px] font-mono text-slate-300 tabular-nums">
              {Math.round(result.score * 100)}%
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

const SearchResult = memo(SearchResultInner);
SearchResult.displayName = "SearchResult";
export default SearchResult;
