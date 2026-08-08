/**
 * components/chat/LoadingMessage.tsx
 *
 * Animated "AI is thinking" indicator shown while a request is in flight.
 * Uses CSS animation for the typing dots — no JS interval needed.
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import { Sparkles } from "lucide-react";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LoadingMessage() {
  return (
    <div
      className="flex items-start gap-2.5"
      role="status"
      aria-label="AI is generating a response"
      aria-live="polite"
    >
      {/* AI Avatar */}
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 shadow-sm mt-0.5"
        aria-hidden="true"
      >
        <Sparkles className="h-4 w-4 text-white" />
      </div>

      {/* Bubble */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-500 pl-1">
          Plenary AI
        </span>

        <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200 px-4 py-3.5 shadow-sm">
          {/* Animated dots */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span
              className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce"
              style={{ animationDelay: "0ms" }}
            />
            <span
              className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce"
              style={{ animationDelay: "150ms" }}
            />
            <span
              className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce"
              style={{ animationDelay: "300ms" }}
            />
          </div>
          <span className="sr-only">AI is generating a response…</span>
        </div>
      </div>
    </div>
  );
}
