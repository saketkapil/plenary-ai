/**
 * components/decisions/DecisionCard.tsx
 *
 * Renders a single enriched decision in a premium card format.
 *
 * Features:
 *   - Decision type badge (DecisionConfidenceBadge)
 *   - Speaker avatar (SpeakerBadge)
 *   - Timestamp chip
 *   - Full description
 *   - Participant list
 *   - Hover elevation animation
 *   - Copy to clipboard
 *
 * Pure presentation — no hooks.
 */

"use client";

import React, { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Clock, Copy, Check, Users } from "lucide-react";
import DecisionConfidenceBadge from "./DecisionConfidenceBadge";
import SpeakerBadge from "@/components/transcript/SpeakerBadge";
import { formatTimestamp } from "@/types/intelligence";
import type { EnrichedDecision } from "@/types/decision";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecisionCardProps {
  readonly decision: EnrichedDecision;
  readonly isHighlighted?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function DecisionCardInner({ decision, isHighlighted = false }: DecisionCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(decision.description);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — ignore silently
    }
  }, [decision.description]);

  return (
    <Card
      id={`decision-${decision.index}`}
      className={cn(
        "group relative rounded-xl border bg-white shadow-sm",
        "transition-all duration-200 ease-out",
        "hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300",
        isHighlighted
          ? "border-indigo-300 bg-indigo-50/30 shadow-indigo-100"
          : "border-slate-200"
      )}
      role="article"
      aria-label={`Decision: ${decision.title}`}
    >
      {/* Left accent bar — colour by type */}
      <div
        className={cn(
          "absolute left-0 top-3 bottom-3 w-0.5 rounded-full",
          {
            decision: "bg-amber-400",
            agreement: "bg-emerald-400",
            conclusion: "bg-blue-400",
            approval: "bg-indigo-400",
            rejection: "bg-red-400",
          }[decision.decision_type]
        )}
        aria-hidden="true"
      />

      <CardContent className="px-5 py-4 pl-6">
        {/* Row 1: type badge + timestamp + copy */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <DecisionConfidenceBadge type={decision.decision_type} />
          </div>
          <div className="flex items-center gap-2">
            {decision.timestamp_seconds !== null && (
              <div className="flex items-center gap-1 text-xs text-slate-400 font-mono">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatTimestamp(decision.timestamp_seconds)}
              </div>
            )}
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? "Copied" : "Copy decision text"}
              title={copied ? "Copied!" : "Copy to clipboard"}
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-md",
                "opacity-0 group-hover:opacity-100 transition-all duration-150",
                "text-slate-400 hover:bg-slate-100 hover:text-slate-600",
                "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
                copied && "opacity-100 text-emerald-500"
              )}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Row 2: title */}
        <h3 className="text-sm font-semibold text-slate-900 leading-snug mb-1.5">
          {decision.title}
        </h3>

        {/* Row 3: full description (if differs from title) */}
        {decision.description !== decision.title && (
          <p className="text-sm leading-relaxed text-slate-600 mb-3">
            {decision.description}
          </p>
        )}

        {/* Row 4: speaker + participants */}
        {decision.participants.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
            {/* Primary speaker */}
            <SpeakerBadge
              label={decision.primary_speaker}
              initials={decision.speaker_initials}
              colorIndex={decision.speaker_color_index}
              size="sm"
              showName
            />

            {/* Additional participants */}
            {decision.participants.length > 1 && (
              <div className="flex items-center gap-1 text-xs text-slate-400">
                <Users className="h-3 w-3" aria-hidden="true" />
                <span>
                  +{decision.participants.length - 1} participant
                  {decision.participants.length - 1 > 1 ? "s" : ""}
                </span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const DecisionCard = React.memo(DecisionCardInner);
DecisionCard.displayName = "DecisionCard";
export default DecisionCard;
