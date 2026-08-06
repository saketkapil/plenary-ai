/**
 * components/transcript/SpeakerBadge.tsx
 *
 * Displays a speaker's avatar (initials + consistent colour) and name.
 * Used in TranscriptCard and TranscriptFilters.
 *
 * Props:
 *   label        — speaker display name
 *   initials     — ≤2-char initials (pre-computed by enrichSegment)
 *   colorIndex   — 0-based index into SPEAKER_COLORS
 *   size         — "sm" | "md" | "lg"
 *   showName     — whether to render the name beside the avatar
 *   className    — optional extra classes on the root element
 */

import React from "react";
import { cn } from "@/lib/utils";
import { SPEAKER_COLORS } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SpeakerBadgeProps {
  readonly label: string;
  readonly initials: string;
  readonly colorIndex: number;
  readonly size?: "sm" | "md" | "lg";
  readonly showName?: boolean;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Size maps
// ---------------------------------------------------------------------------

const AVATAR_SIZE: Record<string, string> = {
  sm: "h-6 w-6 text-[10px]",
  md: "h-8 w-8 text-xs",
  lg: "h-10 w-10 text-sm",
};

const NAME_SIZE: Record<string, string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function SpeakerBadge({
  label,
  initials,
  colorIndex,
  size = "md",
  showName = true,
  className,
}: SpeakerBadgeProps) {
  const color = SPEAKER_COLORS[colorIndex % SPEAKER_COLORS.length];

  return (
    <div
      className={cn("flex items-center gap-2 min-w-0", className)}
      aria-label={`Speaker: ${label}`}
    >
      {/* Avatar circle */}
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-offset-1 select-none",
          AVATAR_SIZE[size],
          color.bg,
          color.text,
          color.ring
        )}
        aria-hidden="true"
      >
        {initials}
      </span>

      {/* Speaker name */}
      {showName && (
        <span
          className={cn(
            "truncate font-medium text-slate-700 leading-none",
            NAME_SIZE[size]
          )}
        >
          {label}
        </span>
      )}
    </div>
  );
}
