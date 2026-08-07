/**
 * hooks/useChat.ts
 *
 * Central state hook for the AI Chat module (Module 7 Part 1 + Part 2).
 *
 * Features:
 *   - Streaming via streamQuestion with automatic fallback to askQuestion
 *   - AbortController for cancel/abort generation
 *   - localStorage conversation persistence keyed by meetingId
 *   - Regenerate last assistant response
 *   - Retry last failed message
 *   - Meeting title fetched via React Query
 */

"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  askQuestion,
  streamQuestion,
  getMeetingMetadata,
} from "@/services/chat.service";
import {
  MAX_QUESTION_LENGTH,
  HISTORY_KEY_PREFIX,
} from "@/types/chat";
import type {
  ChatMessage,
  UseChatReturn,
  PersistedConversation,
  PersistedMessage,
} from "@/types/chat";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function genId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function now(): Date {
  return new Date();
}

// ---------------------------------------------------------------------------
// localStorage persistence
// ---------------------------------------------------------------------------

function storageKey(meetingId: number): string {
  return `${HISTORY_KEY_PREFIX}${meetingId}`;
}

function saveHistory(meetingId: number, messages: readonly ChatMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    const persisted: PersistedConversation = {
      meetingId,
      savedAt: new Date().toISOString(),
      messages: messages.map((m): PersistedMessage => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp.toISOString(),
        status: m.status,
        sources: m.sources,
        errorMessage: m.errorMessage,
      })),
    };
    localStorage.setItem(storageKey(meetingId), JSON.stringify(persisted));
  } catch {
    // Storage quota exceeded or unavailable — silently ignore
  }
}

function loadHistory(meetingId: number): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(meetingId));
    if (!raw) return [];
    const persisted = JSON.parse(raw) as PersistedConversation;
    if (persisted.meetingId !== meetingId) return [];
    return persisted.messages.map((m): ChatMessage => ({
      id: m.id,
      role: m.role,
      content: m.content,
      timestamp: new Date(m.timestamp),
      status: m.status === "error" ? "success" : m.status, // don't restore errors
      sources: m.sources,
      errorMessage: m.errorMessage,
    })).filter((m) => m.status !== "error"); // strip error messages on restore
  } catch {
    return [];
  }
}

function clearHistory(meetingId: number): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(storageKey(meetingId));
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useChat(meetingId: number, enabled = true): UseChatReturn {
  // ── Conversation state ──────────────────────────────────────────────────
  // Start empty on both server and first client render to avoid hydration
  // mismatch (localStorage is only available client-side).
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Hydrate from localStorage after mount (client-only)
  useEffect(() => {
    const stored = loadHistory(meetingId);
    if (stored.length > 0) setMessages(stored);
    hydratedRef.current = true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);

  // AbortController for streaming/cancellation
  const abortRef = useRef<AbortController | null>(null);

  // Track whether we've hydrated from localStorage yet
  const hydratedRef = useRef(false);

  // ── Persist history — only after hydration to avoid wiping localStorage ─
  useEffect(() => {
    if (!hydratedRef.current) return; // skip the initial empty render
    saveHistory(meetingId, messages);
  }, [messages, meetingId]);

  // ── Meeting title ───────────────────────────────────────────────────────
  const metaQuery = useQuery({
    queryKey: ["chat-meeting-meta", meetingId],
    queryFn: () => getMeetingMetadata(meetingId),
    enabled: enabled && meetingId > 0,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  // ── Abort ────────────────────────────────────────────────────────────────
  const abortGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    setIsStreaming(false);
  }, []);

  // ── Core send logic ─────────────────────────────────────────────────────
  const doSend = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || isLoading) return;

      setErrorMessage(null);
      setLastQuestion(trimmed);

      // User bubble
      const userMsg: ChatMessage = {
        id: genId(),
        role: "user",
        content: trimmed,
        timestamp: now(),
        status: "success",
      };
      setMessages((prev) => [...prev, userMsg]);

      // Placeholder for streaming assistant bubble
      const assistantId = genId();
      setIsLoading(true);

      // Create abort controller for this request
      const controller = new AbortController();
      abortRef.current = controller;

      // ── Attempt streaming ────────────────────────────────────────────────
      let streamedSuccessfully = false;
      let streamedContent = "";

      // Insert empty streaming bubble immediately
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          timestamp: now(),
          status: "sending",
          sources: [],
        },
      ]);
      setIsStreaming(true);

      try {
        streamedSuccessfully = await streamQuestion(
          meetingId,
          trimmed,
          {
            onToken: (token) => {
              if (controller.signal.aborted) return;
              streamedContent += token;
              // Update the streaming bubble in place
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: streamedContent, status: "sending" }
                    : m
                )
              );
            },
            onDone: (sources) => {
              if (controller.signal.aborted) return;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: streamedContent,
                        status: "success",
                        sources,
                      }
                    : m
                )
              );
            },
            onError: () => {
              streamedSuccessfully = false;
            },
          },
          controller.signal
        );
      } catch {
        streamedSuccessfully = false;
      }

      setIsStreaming(false);

      // ── Fallback to standard endpoint ────────────────────────────────────
      if (!streamedSuccessfully && !controller.signal.aborted) {
        // Remove the empty streaming bubble
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));

        try {
          const response = await askQuestion(meetingId, trimmed, controller.signal);

          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              content: response.answer,
              timestamp: now(),
              status: "success",
              sources: response.sources,
            },
          ]);
        } catch (err) {
          if (controller.signal.aborted) {
            // Silently discard aborted requests
            setIsLoading(false);
            abortRef.current = null;
            return;
          }
          const msg =
            err instanceof Error ? err.message : "An unknown error occurred.";
          setErrorMessage(msg);
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              content: "",
              timestamp: now(),
              status: "error",
              errorMessage: msg,
            },
          ]);
        }
      } else if (controller.signal.aborted) {
        // Remove incomplete streaming bubble on abort
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      }

      setIsLoading(false);
      abortRef.current = null;
    },
    [isLoading, meetingId]
  );

  // ── sendMessage ──────────────────────────────────────────────────────────
  const sendMessage = useCallback(async () => {
    const q = inputValue.trim();
    if (!q) return;
    setInputValue("");
    await doSend(q);
  }, [inputValue, doSend]);

  // ── sendQuestion (example prompts) ──────────────────────────────────────
  const sendQuestion = useCallback(
    async (question: string) => {
      setInputValue("");
      await doSend(question);
    },
    [doSend]
  );

  // ── regenerateLast ───────────────────────────────────────────────────────
  const regenerateLast = useCallback(async () => {
    if (!lastQuestion || isLoading) return;
    // Remove the last assistant message (success or error)
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last?.role === "assistant") return prev.slice(0, -1);
      return prev;
    });
    // Also remove the last user message so doSend re-adds it
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last?.role === "user") return prev.slice(0, -1);
      return prev;
    });
    setErrorMessage(null);
    await doSend(lastQuestion);
  }, [lastQuestion, isLoading, doSend]);

  // ── retryLast ────────────────────────────────────────────────────────────
  const retryLast = useCallback(async () => {
    if (!lastQuestion) return;
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last?.status === "error") return prev.slice(0, -1);
      return prev;
    });
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last?.role === "user") return prev.slice(0, -1);
      return prev;
    });
    setErrorMessage(null);
    await doSend(lastQuestion);
  }, [doSend, lastQuestion]);

  // ── clearConversation ────────────────────────────────────────────────────
  const clearConversation = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setErrorMessage(null);
    setInputValue("");
    setLastQuestion(null);
    setIsLoading(false);
    setIsStreaming(false);
    clearHistory(meetingId);
  }, [meetingId]);

  // ── Derived ──────────────────────────────────────────────────────────────
  const canRetry =
    !isLoading &&
    lastQuestion !== null &&
    messages.length > 0 &&
    messages[messages.length - 1]?.status === "error";

  const canAbort = isLoading || isStreaming;

  return {
    messages,
    isLoading,
    isStreaming,
    errorMessage,
    inputValue,
    setInputValue: useCallback((v: string) => setInputValue(v), []),
    sendMessage,
    sendQuestion,
    abortGeneration,
    regenerateLast,
    clearConversation,
    retryLast,
    canRetry,
    canAbort,
    meetingTitle: metaQuery.data?.title ?? `Meeting #${meetingId}`,
    charCount: inputValue.length,
    maxChars: MAX_QUESTION_LENGTH,
  };
}
