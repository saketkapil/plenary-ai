/**
 * components/transcript/TranscriptTimestamp.tsx
 *
 * Displays a formatted HH:MM:SS timestamp as a clickable chip.
 * Clicking highlights the row and prepares for future media sync.
 *
 * Props:
 *   seconds      — raw seconds value (null renders "—")
 *   isActive     — whether this row is currently highlighted
 *   onClick      — callback with the seconds value when clicked
 *   className    — optional extra classes
 */

import React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatTimestamp } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptTimestampProps {
  readonly seconds: number | null;
  readonly isActive?: boolean;
  readonly onClick?: (seconds: number) => void;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TranscriptTimestamp({
  seconds,
  isActive = false,
  onClick,
  className,
}: TranscriptTimestampProps) {
  const label = formatTimestamp(seconds);
  const isClickable = seconds !== null && onClick !== undefined;

  const handleClick = () => {
    if (isClickable) onClick(seconds!);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isClickable && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onClick(seconds!);
    }
  };

  return (
    <span
      role={isClickable ? "button" : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={isClickable ? handleClick : undefined}
      onKeyDown={isClickable ? handleKeyDown : undefined}
      aria-label={`Timestamp ${label}${isClickable ? " — click to jump" : ""}`}
      aria-pressed={isActive ? "true" : undefined}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs",
        "border transition-colors duration-150 select-none",
        isActive
          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
          : "border-slate-200 bg-slate-50 text-slate-500",
        isClickable &&
          "cursor-pointer hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1",
        className
      )}
    >
      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}
