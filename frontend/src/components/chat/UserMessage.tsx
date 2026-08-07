/**
 * components/chat/UserMessage.tsx
 *
 * Renders a user message bubble — right-aligned, indigo background.
 * Includes timestamp and copy button on hover.
 *
 * Pure presentation — no hooks.
 */

"use client";

import React, { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Copy, Check } from "lucide-react";
import ChatBubble from "./ChatBubble";
import type { ChatMessage } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface UserMessageProps {
  readonly message: ChatMessage;
}

// ---------------------------------------------------------------------------
// Timestamp formatter
// ---------------------------------------------------------------------------

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function UserMessage({ message }: UserMessageProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — silently ignore
    }
  }, [message.content]);

  return (
    <div
      className="group flex flex-col items-end gap-1.5"
      aria-label="Your message"
    >
      {/* Bubble */}
      <ChatBubble role="user">
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
      </ChatBubble>

      {/* Timestamp + copy */}
      <div className="flex items-center gap-2 pr-1">
        <span className="text-[10px] text-slate-400">
          {formatTime(message.timestamp)}
        </span>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Copied" : "Copy message"}
          title={copied ? "Copied!" : "Copy to clipboard"}
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded text-slate-400",
            "opacity-0 group-hover:opacity-100 transition-all duration-150",
            "hover:text-slate-600 focus-visible:opacity-100",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
            copied && "opacity-100 text-emerald-500"
          )}
        >
          {copied
            ? <Check className="h-3 w-3" aria-hidden="true" />
            : <Copy className="h-3 w-3" aria-hidden="true" />
          }
        </button>
      </div>
    </div>
  );
}
