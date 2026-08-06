/**
 * components/intelligence/SummaryCard.tsx
 *
 * Renders the full AI-generated meeting summary with rich markdown support.
 * Supports expand/collapse, copy, and download as plain text.
 *
 * Features:
 *   - react-markdown rendering (headings, lists, bold, italic, tables, code)
 *   - Collapsible body with smooth height animation (collapsed = 320px)
 *   - Copy full markdown text to clipboard
 *   - Download as .txt file
 *   - Key highlights chips
 *   - Loading skeleton, error state, empty state
 *
 * Presentation-only: receives all data via props, no API knowledge.
 */

"use client";

import React, { useState, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FileText,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Download,
  AlertCircle,
  FileX,
} from "lucide-react";
import type { TopicSummary } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SummaryCardProps {
  readonly executiveSummary: string;
  readonly detailedSummary: string;
  readonly keyHighlights: readonly string[];
  readonly topicSummaries: readonly TopicSummary[];
  readonly isLoading?: boolean;
  readonly errorMessage?: string | null;
}

// ---------------------------------------------------------------------------
// Markdown component overrides — apply Tailwind prose styles inline
// ---------------------------------------------------------------------------

const markdownComponents: React.ComponentProps<typeof ReactMarkdown>["components"] = {
  h1: ({ children }) => (
    <h1 className="mb-3 mt-5 text-base font-semibold text-slate-900 first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2 mt-4 text-sm font-semibold text-slate-800 first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-3 text-sm font-medium text-slate-700 first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 text-sm leading-relaxed text-slate-700 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 space-y-1 pl-5 text-sm text-slate-700 list-disc marker:text-slate-400">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 space-y-1 pl-5 text-sm text-slate-700 list-decimal marker:text-slate-400">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="leading-relaxed">{children}</li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-slate-900">{children}</strong>
  ),
  em: ({ children }) => (
    <em className="italic text-slate-600">{children}</em>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3 border-l-2 border-indigo-200 pl-4 text-sm italic text-slate-500">
      {children}
    </blockquote>
  ),
  code: ({ children, className }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      return (
        <pre className="mb-3 overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 text-xs text-slate-100">
          <code>{children}</code>
        </pre>
      );
    }
    return (
      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">
        {children}
      </code>
    );
  },
  table: ({ children }) => (
    <div className="mb-3 overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="bg-slate-50 px-4 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-t border-slate-100 px-4 py-2.5 text-sm text-slate-700">
      {children}
    </td>
  ),
};

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function SummaryCardSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded" />
            <Skeleton className="h-5 w-28" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-6 pb-6 space-y-3">
        {/* Highlights chips */}
        <div className="flex flex-wrap gap-2 pb-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-24 rounded-full" />
          ))}
        </div>
        {/* Body lines */}
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton
            key={i}
            className={cn("h-4", i % 3 === 2 ? "w-3/4" : "w-full")}
          />
        ))}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Error / Empty states
// ---------------------------------------------------------------------------

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="rounded-xl border border-red-100 bg-red-50/40 shadow-sm">
      <CardContent className="px-6 py-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <AlertCircle className="h-8 w-8 text-red-400" />
          <p className="text-sm font-medium text-red-700">
            Failed to load meeting summary
          </p>
          <p className="text-xs text-red-500 max-w-sm">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardContent className="px-6 py-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <FileX className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">
            No summary available
          </p>
          <p className="text-xs text-slate-400 max-w-sm">
            A detailed summary was not generated for this meeting.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const COLLAPSED_HEIGHT = 320;

/**
 * SummaryCard
 *
 * Full markdown-rendered meeting summary with expandable body,
 * key highlight chips, copy, and download actions.
 */
export default function SummaryCard({
  executiveSummary,
  detailedSummary,
  keyHighlights,
  topicSummaries,
  isLoading = false,
  errorMessage = null,
}: SummaryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const fullContent = [
    executiveSummary && `## Executive Summary\n\n${executiveSummary}`,
    detailedSummary && `## Detailed Summary\n\n${detailedSummary}`,
    topicSummaries.length > 0 &&
      `## Topic Breakdown\n\n${topicSummaries
        .map((t) => `### ${t.topic}\n\n${t.summary}`)
        .join("\n\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const handleCopy = useCallback(async () => {
    if (!fullContent) return;
    try {
      await navigator.clipboard.writeText(fullContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Silently ignore clipboard errors
    }
  }, [fullContent]);

  const handleDownload = useCallback(() => {
    if (!fullContent) return;
    const blob = new Blob([fullContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meeting-summary.txt";
    a.click();
    URL.revokeObjectURL(url);
  }, [fullContent]);

  // ── States ─────────────────────────────────────────────────────────────
  if (isLoading) return <SummaryCardSkeleton />;
  if (errorMessage) return <ErrorState message={errorMessage} />;
  if (!fullContent.trim()) return <EmptyState />;

  const hasHighlights = keyHighlights.length > 0;

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-6">
        <div className="flex items-start justify-between gap-4">
          {/* Title */}
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100"
              aria-hidden="true"
            >
              <FileText className="h-4 w-4 text-slate-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Meeting Summary
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                AI-generated detailed analysis
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              className={cn(
                "h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600",
                copied && "text-emerald-600 hover:text-emerald-600"
              )}
              aria-label={copied ? "Copied" : "Copy summary"}
              title="Copy to clipboard"
            >
              {copied ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleDownload}
              className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Download summary as text file"
              title="Download"
            >
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-6 pb-6">
        {/* Key Highlights */}
        {hasHighlights && (
          <div
            className="mb-4 flex flex-wrap gap-2"
            aria-label="Key highlights"
          >
            {keyHighlights.map((highlight, i) => (
              <Badge
                key={i}
                variant="secondary"
                className="rounded-full bg-indigo-50 text-indigo-700 border-indigo-100 text-xs font-normal px-3 py-1 hover:bg-indigo-100 transition-colors"
              >
                {highlight}
              </Badge>
            ))}
          </div>
        )}

        {/* Markdown content — collapsible */}
        <div
          className={cn(
            "relative overflow-hidden transition-all duration-300 ease-in-out",
            !expanded && `max-h-[${COLLAPSED_HEIGHT}px]`
          )}
          style={{ maxHeight: expanded ? "none" : `${COLLAPSED_HEIGHT}px` }}
        >
          <ScrollArea className={expanded ? "h-auto" : undefined}>
            <div className="prose-reset">
              <ReactMarkdown components={markdownComponents}>
                {fullContent}
              </ReactMarkdown>
            </div>
          </ScrollArea>

          {/* Fade overlay when collapsed */}
          {!expanded && (
            <div
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-white to-transparent"
              aria-hidden="true"
            />
          )}
        </div>

        {/* Expand / Collapse toggle */}
        <div className="mt-3 flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-xs text-slate-500 hover:text-slate-700 hover:bg-slate-50 gap-1.5"
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse summary" : "Expand full summary"}
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Show less
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Read full summary
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
