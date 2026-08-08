/**
 * components/chat/ChatLayout.tsx  (Part 2 — upgraded)
 *
 * Root container for Module 7.
 * Wires: abort, regenerate, streaming state, sidebar, history.
 */

"use client";

import React, { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { useChat } from "@/hooks/useChat";
import ChatHeader from "./ChatHeader";
import ChatWindow from "./ChatWindow";
import ChatInput from "./ChatInput";
import ChatSidebar from "./ChatSidebar";

export interface ChatLayoutProps {
  readonly meetingId: number;
}

export default function ChatLayout({ meetingId }: ChatLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const {
    messages,
    isLoading,
    isStreaming,
    inputValue,
    setInputValue,
    sendMessage,
    sendQuestion,
    abortGeneration,
    regenerateLast,
    clearConversation,
    retryLast,
    canRetry,
    canAbort,
    meetingTitle,
    charCount,
    maxChars,
  } = useChat(meetingId);

  const handlePromptClick = useCallback(
    (prompt: string) => { void sendQuestion(prompt); },
    [sendQuestion]
  );

  return (
    <div
      className={cn(
        "flex h-[100dvh] w-full flex-col bg-slate-50 lg:flex-row"
      )}
      aria-label="AI Chat Assistant"
    >
      {/* ── Main column ─────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">

        <ChatHeader
          meetingTitle={meetingTitle}
          messageCount={messages.length}
          isConnected={true}
          onClear={clearConversation}
        />

        <ChatWindow
          messages={messages}
          isLoading={isLoading}
          isStreaming={isStreaming}
          meetingTitle={meetingTitle}
          canRetry={canRetry}
          onRetry={retryLast}
          onRegenerate={regenerateLast}
          isRetrying={isLoading && canRetry}
          isRegenerating={isLoading}
          onPromptClick={handlePromptClick}
          className="flex-1 bg-slate-50"
        />

        {/* Input bar */}
        <div className="border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          {/* Abort strip — shown only while generating */}
          {canAbort && (
            <div className="mb-2 flex items-center justify-center">
              <button
                type="button"
                onClick={abortGeneration}
                className={cn(
                  "flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50",
                  "px-4 py-1.5 text-xs font-medium text-rose-600",
                  "hover:bg-rose-100 hover:border-rose-300 transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                )}
                aria-label="Stop generation"
              >
                <span
                  className="h-2 w-2 rounded-sm bg-rose-500"
                  aria-hidden="true"
                />
                Stop generating
              </button>
            </div>
          )}

          <ChatInput
            value={inputValue}
            onChange={setInputValue}
            onSend={sendMessage}
            isLoading={isLoading}
            charCount={charCount}
            maxChars={maxChars}
          />
        </div>
      </div>

      {/* ── Sidebar ─────────────────────────────────────────────── */}
      <ChatSidebar
        meetingTitle={meetingTitle}
        messageCount={messages.length}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((v) => !v)}
        onPromptClick={handlePromptClick}
      />
    </div>
  );
}
