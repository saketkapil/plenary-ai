/**
 * components/chat/ChatInput.tsx
 *
 * Chat textarea with send button, character counter, and keyboard shortcuts.
 *
 * Features:
 *   - Enter to send, Shift+Enter for newline
 *   - Character counter with colour feedback near limit
 *   - Disabled state while loading
 *   - Auto-resize textarea (grows to ~5 lines then scrolls)
 *   - Accessible labels and roles
 *
 * Pure presentation — caller owns state via useChat hook.
 */

"use client";

import React, { useRef, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Send, Loader2 } from "lucide-react";
import { MAX_QUESTION_LENGTH } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatInputProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly isLoading: boolean;
  readonly charCount: number;
  readonly maxChars?: number;
  readonly placeholder?: string;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Auto-resize helper
// ---------------------------------------------------------------------------

function resizeTextarea(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  const lineH = 24;
  const maxH = lineH * 5; // max 5 lines
  el.style.height = `${Math.min(el.scrollHeight, maxH)}px`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatInput({
  value,
  onChange,
  onSend,
  isLoading,
  charCount,
  maxChars = MAX_QUESTION_LENGTH,
  placeholder = "Ask anything about this meeting…",
  className,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Resize on value change
  useEffect(() => {
    if (textareaRef.current) {
      resizeTextarea(textareaRef.current);
    }
  }, [value]);

  const canSend = value.trim().length > 0 && !isLoading && charCount <= maxChars;

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (canSend) onSend();
      }
    },
    [canSend, onSend]
  );

  // Colour of counter near limit
  const counterPct = charCount / maxChars;
  const counterClass =
    counterPct >= 0.95
      ? "text-red-500"
      : counterPct >= 0.8
      ? "text-amber-500"
      : "text-slate-400";

  return (
    <div
      className={cn(
        "relative flex flex-col gap-0 rounded-2xl border border-slate-200 bg-white shadow-sm",
        "focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100",
        "transition-all duration-150",
        isLoading && "opacity-75",
        className
      )}
    >
      {/* Textarea */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={isLoading}
        maxLength={maxChars}
        rows={1}
        aria-label="Ask a question about this meeting"
        aria-multiline="true"
        aria-describedby="chat-input-hint"
        className={cn(
          "w-full resize-none rounded-t-2xl bg-transparent px-4 pt-3.5 pb-1",
          "text-sm text-slate-800 placeholder-slate-400",
          "focus:outline-none",
          "disabled:cursor-not-allowed",
          "leading-6 min-h-[44px]"
        )}
      />

      {/* Footer: hint + counter + send button */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
        <span
          id="chat-input-hint"
          className="text-[10px] text-slate-400 select-none"
          aria-live="polite"
        >
          {isLoading
            ? "Generating response…"
            : "Enter to send · Shift+Enter for new line"
          }
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {/* Character counter — only show when user starts typing */}
          {charCount > 0 && (
            <span
              className={cn("text-[10px] tabular-nums", counterClass)}
              aria-label={`${charCount} of ${maxChars} characters`}
            >
              {charCount} / {maxChars}
            </span>
          )}

          {/* Send button */}
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            aria-label={isLoading ? "Generating response" : "Send message"}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
              canSend
                ? "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 active:scale-95"
                : "bg-slate-100 text-slate-400 cursor-not-allowed"
            )}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
