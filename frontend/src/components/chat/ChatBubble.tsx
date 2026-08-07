/**
 * components/chat/ChatBubble.tsx
 *
 * Generic styled bubble wrapper used by UserMessage and AssistantMessage.
 * Handles alignment, background, border-radius, max-width, and shadow.
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import type { MessageRole } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatBubbleProps {
  readonly role: MessageRole;
  readonly children: React.ReactNode;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Bubble config per role
// ---------------------------------------------------------------------------

const BUBBLE_CONFIG: Record<MessageRole, string> = {
  user: cn(
    "ml-auto max-w-[75%] rounded-2xl rounded-tr-sm",
    "bg-indigo-600 text-white shadow-sm shadow-indigo-200"
  ),
  assistant: cn(
    "mr-auto max-w-[85%] rounded-2xl rounded-tl-sm",
    "bg-white border border-slate-200 text-slate-800 shadow-sm"
  ),
  system: cn(
    "mx-auto max-w-[70%] rounded-xl",
    "bg-slate-100 text-slate-500 text-center"
  ),
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatBubble({ role, children, className }: ChatBubbleProps) {
  return (
    <div
      className={cn(
        "relative px-4 py-3 text-sm leading-relaxed",
        BUBBLE_CONFIG[role],
        className
      )}
    >
      {children}
    </div>
  );
}
