/**
 * components/chat/EmptyChat.tsx
 *
 * Welcome screen shown when the conversation is empty.
 * Displays AI logo, welcome message, and example prompt chips.
 *
 * Pure presentation — caller handles prompt clicks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Sparkles, MessageSquare } from "lucide-react";
import { EXAMPLE_PROMPTS } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EmptyChatProps {
  readonly meetingTitle: string;
  readonly onPromptClick: (prompt: string) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function EmptyChat({
  meetingTitle,
  onPromptClick,
}: EmptyChatProps) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12"
      aria-label="Start a conversation"
    >
      {/* Logo */}
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-200">
          <Sparkles className="h-8 w-8 text-white" aria-hidden="true" />
          {/* Subtle glow ring */}
          <div
            className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 opacity-25 blur-md -z-10"
            aria-hidden="true"
          />
        </div>

        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-900">
            Plenary AI Assistant
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-sm leading-relaxed">
            Ask anything about{" "}
            <span className="font-medium text-slate-700 italic">
              {meetingTitle}
            </span>
            . I&apos;ll answer using the meeting transcript.
          </p>
        </div>
      </div>

      {/* Example prompts */}
      <div className="w-full max-w-lg">
        <p className="mb-3 text-center text-xs font-medium text-slate-400 uppercase tracking-wide">
          Try asking
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onPromptClick(prompt)}
              className={cn(
                "group flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3",
                "text-left text-sm text-slate-600 shadow-sm",
                "hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700",
                "hover:shadow-md transition-all duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              )}
            >
              <MessageSquare
                className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-indigo-500 mt-0.5 transition-colors"
                aria-hidden="true"
              />
              <span className="leading-snug">{prompt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
