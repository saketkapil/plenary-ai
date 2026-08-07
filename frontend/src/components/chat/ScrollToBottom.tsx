/**
 * components/chat/ScrollToBottom.tsx
 *
 * Floating "scroll to bottom" button that appears when the user has
 * scrolled up in the conversation.
 *
 * Pure presentation — caller owns scroll logic.
 */

import React, { memo } from "react";
import { cn } from "@/lib/utils";
import { ArrowDown } from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScrollToBottomProps {
  readonly visible: boolean;
  readonly onClick: () => void;
  readonly unreadCount?: number;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function ScrollToBottomInner({ visible, onClick, unreadCount = 0 }: ScrollToBottomProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Scroll to latest message"
      className={cn(
        "absolute bottom-4 left-1/2 -translate-x-1/2",
        "flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2",
        "text-xs font-medium text-slate-600 shadow-lg",
        "hover:bg-slate-50 hover:shadow-xl hover:border-slate-300",
        "active:scale-95",
        "transition-all duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
        // Show/hide with smooth animation
        visible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-4 pointer-events-none"
      )}
    >
      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
      {unreadCount > 0 ? (
        <span>
          {unreadCount} new message{unreadCount > 1 ? "s" : ""}
        </span>
      ) : (
        <span>Scroll to bottom</span>
      )}
    </button>
  );
}

const ScrollToBottom = memo(ScrollToBottomInner);
ScrollToBottom.displayName = "ScrollToBottom";
export default ScrollToBottom;
