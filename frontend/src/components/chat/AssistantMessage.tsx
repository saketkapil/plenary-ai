/**
 * components/chat/AssistantMessage.tsx  (Part 2 — upgraded)
 *
 * Renders an AI assistant message with:
 *   - AI avatar (animated pulse while streaming)
 *   - Markdown-rendered content via MarkdownContent
 *   - Streaming cursor indicator
 *   - Citation cards via CitationCardList
 *   - Quick actions toolbar (copy, regenerate, thumbs, share)
 *   - Timestamp
 *   - Smooth entrance animation
 *
 * Pure presentation — no hooks.
 */

"use client";

import React, { memo } from "react";
import { cn } from "@/lib/utils";
import { Sparkles } from "lucide-react";
import ChatBubble from "./ChatBubble";
import MarkdownContent from "./MarkdownContent";
import CitationCardList from "./CitationCard";
import QuickActions from "./QuickActions";
import type { ChatMessage } from "@/types/chat";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AssistantMessageProps {
  readonly message: ChatMessage;
  readonly isStreaming?: boolean;
  readonly onRegenerate?: () => void;
  readonly isRegenerating?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function AssistantMessageInner({
  message,
  isStreaming = false,
  onRegenerate,
  isRegenerating = false,
}: AssistantMessageProps) {
  const streaming = isStreaming && message.status === "sending";
  const isEmpty = !message.content && streaming;

  return (
    <div
      className={cn(
        "group flex items-start gap-2.5",
        // Entrance animation
        "animate-in fade-in slide-in-from-bottom-2 duration-300"
      )}
      aria-label="AI assistant message"
    >
      {/* AI Avatar */}
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full mt-0.5 shadow-sm",
          "bg-gradient-to-br from-indigo-500 to-violet-600",
          // Pulse while streaming
          streaming && "ring-2 ring-indigo-300 ring-offset-1 animate-pulse"
        )}
        aria-hidden="true"
      >
        <Sparkles className="h-4 w-4 text-white" />
      </div>

      {/* Content column */}
      <div className="flex flex-1 flex-col gap-1.5 min-w-0">
        {/* Name label */}
        <span className="text-xs font-semibold text-slate-500 pl-1">
          Plenary AI
          {streaming && (
            <span className="ml-1.5 text-[10px] font-normal text-indigo-400 animate-pulse">
              thinking…
            </span>
          )}
        </span>

        {/* Message bubble */}
        <ChatBubble role="assistant" className={cn(streaming && "border-indigo-100")}>
          {isEmpty ? (
            /* Skeleton while waiting for first token */
            <div className="flex items-center gap-1.5 py-0.5" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: "300ms" }} />
              <span className="sr-only">Generating response…</span>
            </div>
          ) : (
            <>
              {/* Markdown content */}
              <MarkdownContent content={message.content} />

              {/* Streaming cursor */}
              {streaming && (
                <span
                  className="inline-block h-4 w-0.5 bg-indigo-500 ml-0.5 animate-pulse align-middle"
                  aria-hidden="true"
                />
              )}

              {/* Citation cards — only when complete */}
              {!streaming && message.sources && message.sources.length > 0 && (
                <CitationCardList sources={message.sources} />
              )}
            </>
          )}
        </ChatBubble>

        {/* Footer: timestamp + quick actions */}
        {!streaming && message.content && (
          <div className="flex items-center gap-3 pl-1">
            <span className="text-[10px] text-slate-400">
              {formatTime(message.timestamp)}
            </span>
            <QuickActions
              content={message.content}
              onRegenerate={onRegenerate}
              isRegenerating={isRegenerating}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const AssistantMessage = memo(AssistantMessageInner);
AssistantMessage.displayName = "AssistantMessage";
export default AssistantMessage;
