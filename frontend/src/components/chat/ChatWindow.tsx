/**
 * components/chat/ChatWindow.tsx  (Part 2 — upgraded)
 *
 * Scrollable conversation area with:
 *   - Auto-scroll on new messages (bypassed when user scrolled up)
 *   - Scroll-to-bottom floating button with unread count
 *   - Entrance animations on each message
 *   - Streaming props forwarded to ChatMessage
 *   - Passes onRegenerate down to the last assistant message only
 */

"use client";

import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  memo,
} from "react";
import { cn } from "@/lib/utils";
import ChatMessage from "./ChatMessage";
import EmptyChat from "./EmptyChat";
import ScrollToBottom from "./ScrollToBottom";
import type { ChatMessage as ChatMessageType } from "@/types/chat";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatWindowProps {
  readonly messages: readonly ChatMessageType[];
  readonly isLoading: boolean;
  readonly isStreaming: boolean;
  readonly meetingTitle: string;
  readonly canRetry: boolean;
  readonly onRetry: () => void;
  readonly onRegenerate: () => void;
  readonly isRetrying?: boolean;
  readonly isRegenerating?: boolean;
  readonly onPromptClick: (prompt: string) => void;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Scroll threshold — consider user "at bottom" if within 120px
// ---------------------------------------------------------------------------

const SCROLL_THRESHOLD = 120;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function ChatWindowInner({
  messages,
  isLoading,
  isStreaming,
  meetingTitle,
  canRetry,
  onRetry,
  onRegenerate,
  isRetrying = false,
  isRegenerating = false,
  onPromptClick,
  className,
}: ChatWindowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Track whether user has scrolled away from bottom
  const [atBottom, setAtBottom] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  // Detect scroll position
  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const isNearBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight <= SCROLL_THRESHOLD;
    setAtBottom(isNearBottom);
    if (isNearBottom) setUnreadCount(0);
  }, []);

  // Auto-scroll when new messages arrive — only if already at bottom
  useEffect(() => {
    if (atBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    } else if (messages.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUnreadCount((n) => n + 1);
    }
  }, [messages.length, atBottom]);

  // Also auto-scroll on streaming content updates when at bottom
  useEffect(() => {
    if (isStreaming && atBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "instant" });
    }
  }, [isStreaming, atBottom]);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    setAtBottom(true);
    setUnreadCount(0);
  }, []);

  const isEmpty = messages.length === 0 && !isLoading;

  // Index of the last completed assistant message (for regenerate button)
  const lastAssistantIdx = messages.reduce<number>(
    (acc, m, i) =>
      m.role === "assistant" && m.status === "success" ? i : acc,
    -1
  );

  return (
    <div className={cn("relative flex flex-1 flex-col overflow-hidden", className)}>
      {/* Scrollable message area */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex flex-1 flex-col overflow-y-auto scroll-smooth"
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        aria-relevant="additions"
      >
        {isEmpty ? (
          <EmptyChat
            meetingTitle={meetingTitle}
            onPromptClick={onPromptClick}
          />
        ) : (
          <div className="flex flex-col gap-4 px-4 py-6 sm:px-6">
            {messages.map((msg, idx) => {
              const isLastAssistant = idx === lastAssistantIdx;
              const isCurrentlyStreaming =
                isStreaming && idx === messages.length - 1;

              return (
                <div
                  key={msg.id}
                  className="animate-in fade-in slide-in-from-bottom-1 duration-200"
                >
                  <ChatMessage
                    message={msg}
                    isStreaming={isCurrentlyStreaming}
                    onRetry={
                      idx === messages.length - 1 && canRetry
                        ? onRetry
                        : undefined
                    }
                    onRegenerate={
                      isLastAssistant && !isStreaming
                        ? onRegenerate
                        : undefined
                    }
                    isRetrying={isRetrying}
                    isRegenerating={isRegenerating}
                  />
                </div>
              );
            })}

            {/* Sentinel for auto-scroll */}
            <div ref={bottomRef} aria-hidden="true" className="h-px" />
          </div>
        )}
      </div>

      {/* Floating scroll-to-bottom button */}
      <ScrollToBottom
        visible={!atBottom}
        onClick={scrollToBottom}
        unreadCount={unreadCount}
      />
    </div>
  );
}

const ChatWindow = memo(ChatWindowInner);
ChatWindow.displayName = "ChatWindow";
export default ChatWindow;
