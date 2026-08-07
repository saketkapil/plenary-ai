/**
 * components/chat/ChatMessage.tsx  (Part 2 — updated to pass streaming props)
 *
 * Router component — receives a single ChatMessage and renders the
 * appropriate sub-component based on role and status.
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import UserMessage from "./UserMessage";
import AssistantMessage from "./AssistantMessage";
import ChatError from "./ChatError";
import type { ChatMessage as ChatMessageType } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatMessageProps {
  readonly message: ChatMessageType;
  readonly isStreaming?: boolean;
  readonly onRetry?: () => void;
  readonly onRegenerate?: () => void;
  readonly isRetrying?: boolean;
  readonly isRegenerating?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatMessage({
  message,
  isStreaming = false,
  onRetry,
  onRegenerate,
  isRetrying = false,
  isRegenerating = false,
}: ChatMessageProps) {
  if (message.status === "error") {
    return (
      <ChatError
        errorMessage={message.errorMessage ?? "Something went wrong."}
        onRetry={onRetry}
        isRetrying={isRetrying}
      />
    );
  }

  if (message.role === "user") {
    return <UserMessage message={message} />;
  }

  if (message.role === "assistant") {
    return (
      <AssistantMessage
        message={message}
        isStreaming={isStreaming && message.status === "sending"}
        onRegenerate={onRegenerate}
        isRegenerating={isRegenerating}
      />
    );
  }

  // System messages
  return (
    <div className="flex justify-center">
      <p className="rounded-full bg-slate-100 px-4 py-1.5 text-xs text-slate-500">
        {message.content}
      </p>
    </div>
  );
}
