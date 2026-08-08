/**
 * components/chat/ChatSidebar.tsx
 *
 * Collapsible sidebar shown on desktop (≥lg).
 * Displays:
 *   - Meeting info summary
 *   - Quick-action prompts
 *   - Conversation stats
 *   - Close/open toggle
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Sparkles, MessageSquare, X, ChevronRight } from "lucide-react";
import { EXAMPLE_PROMPTS } from "@/types/chat";
import { Badge } from "@/components/ui/badge";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatSidebarProps {
  readonly meetingTitle: string;
  readonly messageCount: number;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly onPromptClick: (prompt: string) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatSidebar({
  meetingTitle,
  messageCount,
  isOpen,
  onToggle,
  onPromptClick,
}: ChatSidebarProps) {
  return (
    <>
      {/* Sidebar panel */}
      <aside
        className={cn(
          "hidden lg:flex flex-col gap-0 border-l border-slate-200 bg-slate-50/80 backdrop-blur-sm",
          "transition-all duration-300 ease-in-out overflow-hidden flex-shrink-0",
          isOpen ? "w-72 xl:w-80" : "w-0"
        )}
        aria-label="Chat sidebar"
        aria-hidden={!isOpen}
      >
        {/* Inner — clipped by overflow-hidden when closed */}
        {isOpen && (
          <div className="flex flex-col gap-6 p-5 min-w-[288px] xl:min-w-[320px]">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                <span className="text-sm font-semibold text-slate-800">
                  AI Assistant
                </span>
              </div>
              <button
                type="button"
                onClick={onToggle}
                aria-label="Close sidebar"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Meeting info */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wide mb-1.5">
                Meeting
              </p>
              <p className="text-sm font-semibold text-slate-800 leading-snug">
                {meetingTitle}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="rounded-full border-slate-200 bg-slate-50 text-xs text-slate-500"
                >
                  <MessageSquare className="mr-1 h-3 w-3" aria-hidden="true" />
                  {messageCount} {messageCount === 1 ? "message" : "messages"}
                </Badge>
              </div>
            </div>

            {/* Suggested prompts */}
            <div>
              <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wide mb-2.5">
                Suggested questions
              </p>
              <div className="flex flex-col gap-1.5">
                {EXAMPLE_PROMPTS.slice(0, 4).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onPromptClick(prompt)}
                    className={cn(
                      "group flex items-start gap-2 rounded-lg border border-transparent px-3 py-2.5",
                      "text-left text-xs text-slate-600 hover:border-indigo-200",
                      "hover:bg-white hover:text-indigo-700 hover:shadow-sm transition-all duration-150",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    )}
                  >
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-indigo-500 mt-0.5 transition-colors"
                      aria-hidden="true"
                    />
                    <span className="leading-snug">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Footer note */}
            <p className="text-[10px] text-slate-400 leading-relaxed">
              Answers are grounded exclusively in the meeting transcript.
              The AI never generates information not present in the meeting.
            </p>
          </div>
        )}
      </aside>

      {/* Toggle button — only visible when sidebar is closed (desktop) */}
      {!isOpen && (
        <button
          type="button"
          onClick={onToggle}
          aria-label="Open sidebar"
          className={cn(
            "hidden lg:flex items-center justify-center",
            "h-full w-8 border-l border-slate-200 bg-slate-50 text-slate-400",
            "hover:bg-slate-100 hover:text-slate-600 transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          )}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </>
  );
}
