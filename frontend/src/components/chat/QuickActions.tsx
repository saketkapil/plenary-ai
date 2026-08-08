/**
 * components/chat/QuickActions.tsx
 *
 * Action bar shown beneath each assistant message:
 *   Copy · Regenerate · Thumbs Up · Thumbs Down · Share (placeholder)
 *
 * Visibility: hidden by default, revealed on parent group-hover via CSS.
 * Pure presentation — caller handles callbacks.
 */

"use client";

import React, { useState, useCallback, memo } from "react";
import { cn } from "@/lib/utils";
import {
  Copy,
  Check,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Share2,
} from "lucide-react";
import type { QuickActionKind } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface QuickActionsProps {
  readonly content: string;
  readonly onRegenerate?: () => void;
  readonly onFeedback?: (kind: QuickActionKind) => void;
  readonly isRegenerating?: boolean;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Shared button base classes
// ---------------------------------------------------------------------------

const btnBase = cn(
  "flex h-7 w-7 items-center justify-center rounded-lg",
  "text-slate-400 transition-all duration-150",
  "hover:bg-slate-100 hover:text-slate-600",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
  "active:scale-95"
);

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function QuickActionsInner({
  content,
  onRegenerate,
  onFeedback,
  isRegenerating = false,
  className,
}: QuickActionsProps) {
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState<"up" | "down" | null>(null);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — ignore
    }
    onFeedback?.("copy");
  }, [content, onFeedback]);

  const handleThumb = useCallback(
    (kind: "thumbs_up" | "thumbs_down") => {
      const val = kind === "thumbs_up" ? "up" : "down";
      setLiked((prev) => (prev === val ? null : val));
      onFeedback?.(kind);
    },
    [onFeedback]
  );

  const handleShare = useCallback(() => {
    onFeedback?.("share");
    // Placeholder — Part 3 would wire up real sharing
  }, [onFeedback]);

  return (
    <div
      className={cn(
        "flex items-center gap-0.5",
        // Hidden by default, revealed via parent group-hover
        "opacity-0 group-hover:opacity-100 transition-opacity duration-150",
        className
      )}
      role="toolbar"
      aria-label="Message actions"
    >
      {/* Copy */}
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Copied" : "Copy response"}
        title={copied ? "Copied!" : "Copy"}
        className={cn(btnBase, copied && "text-emerald-500 hover:text-emerald-600")}
      >
        {copied
          ? <Check className="h-3.5 w-3.5" aria-hidden="true" />
          : <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        }
      </button>

      {/* Regenerate */}
      {onRegenerate && (
        <button
          type="button"
          onClick={onRegenerate}
          disabled={isRegenerating}
          aria-label={isRegenerating ? "Regenerating…" : "Regenerate response"}
          title="Regenerate"
          className={cn(
            btnBase,
            isRegenerating && "cursor-not-allowed opacity-50"
          )}
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", isRegenerating && "animate-spin")}
            aria-hidden="true"
          />
        </button>
      )}

      {/* Separator */}
      <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

      {/* Thumbs up */}
      <button
        type="button"
        onClick={() => handleThumb("thumbs_up")}
        aria-label="Helpful"
        aria-pressed={liked === "up"}
        title="Helpful"
        className={cn(
          btnBase,
          liked === "up" && "text-emerald-500 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-600"
        )}
      >
        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {/* Thumbs down */}
      <button
        type="button"
        onClick={() => handleThumb("thumbs_down")}
        aria-label="Not helpful"
        aria-pressed={liked === "down"}
        title="Not helpful"
        className={cn(
          btnBase,
          liked === "down" && "text-rose-500 bg-rose-50 hover:bg-rose-100 hover:text-rose-600"
        )}
      >
        <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {/* Share (placeholder) */}
      <button
        type="button"
        onClick={handleShare}
        aria-label="Share"
        title="Share (coming soon)"
        className={btnBase}
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

const QuickActions = memo(QuickActionsInner);
QuickActions.displayName = "QuickActions";
export default QuickActions;
