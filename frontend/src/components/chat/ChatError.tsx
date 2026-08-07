/**
 * components/chat/ChatError.tsx
 *
 * Renders an error message inline in the chat — used when the AI request
 * fails. Includes a retry button.
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Sparkles } from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatErrorProps {
  readonly errorMessage: string;
  readonly onRetry?: () => void;
  readonly isRetrying?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatError({
  errorMessage,
  onRetry,
  isRetrying = false,
}: ChatErrorProps) {
  return (
    <div
      className="flex items-start gap-2.5"
      role="alert"
      aria-label="Error generating response"
    >
      {/* AI Avatar — dimmed on error */}
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 mt-0.5"
        aria-hidden="true"
      >
        <Sparkles className="h-4 w-4 text-red-400" />
      </div>

      {/* Error bubble */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-500 pl-1">
          Plenary AI
        </span>

        <div className="rounded-2xl rounded-tl-sm border border-red-200 bg-red-50 px-4 py-3.5 shadow-sm max-w-[85%]">
          <div className="flex items-start gap-2">
            <AlertCircle
              className="h-4 w-4 text-red-500 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-red-700">
                Something went wrong
              </p>
              <p className="mt-0.5 text-xs text-red-500 leading-relaxed">
                {errorMessage}
              </p>
            </div>
          </div>

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className={cn(
                "mt-3 flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5",
                "text-xs font-medium text-red-600 shadow-sm",
                "hover:bg-red-50 hover:border-red-300 transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400",
                "disabled:opacity-50 disabled:cursor-not-allowed"
              )}
              aria-label="Retry request"
            >
              <RefreshCw
                className={cn("h-3 w-3", isRetrying && "animate-spin")}
                aria-hidden="true"
              />
              {isRetrying ? "Retrying…" : "Try again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
