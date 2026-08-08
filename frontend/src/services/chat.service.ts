/**
 * services/chat.service.ts
 *
 * Service layer for the AI Chat module (Module 7 Part 1 + Part 2).
 *
 * Endpoints:
 *   POST /meetings/{meetingId}/chat          — standard request/response
 *   POST /meetings/{meetingId}/chat/stream   — SSE streaming (if available)
 *
 * Streaming strategy:
 *   1. Try POST /chat/stream via fetch() with SSE parsing.
 *   2. On any failure (404, network, parse error) fall back transparently
 *      to the standard POST /chat endpoint via axios.
 *   3. AbortController signals are forwarded to both paths.
 */

import axios, { AxiosError } from "axios";
import { intelligenceClient } from "@/services/intelligence.service";
import type { ChatRequest, ChatResponse, ChatSource } from "@/types/chat";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ---------------------------------------------------------------------------
// Error normalisation (shared)
// ---------------------------------------------------------------------------

export function normalizeChatError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{ detail?: string }>;
    if (axiosError.response) {
      const { status, data } = axiosError.response;
      if (status === 400) return data?.detail ?? "This meeting has no embeddings yet. Try reprocessing.";
      if (status === 401) return "Unauthorized. Please log in again.";
      if (status === 403) return "You don't have permission to chat about this meeting.";
      if (status === 404) return "Meeting not found.";
      if (status === 409) return data?.detail ?? "Meeting processing is not complete yet.";
      if (status === 422) return "Question is invalid. Please check your input.";
      if (status === 429) return "Too many requests. Please wait a moment before asking again.";
      if (status >= 500) return "The AI service encountered an error. Please try again.";
      return data?.detail ?? `Request failed with status ${status}`;
    }
    if (axiosError.request) return "Network error. Please check your connection.";
    return axiosError.message ?? "An unexpected error occurred.";
  }
  if (error instanceof Error) {
    if (error.name === "AbortError") return "Generation cancelled.";
    return error.message;
  }
  return "An unknown error occurred.";
}

// ---------------------------------------------------------------------------
// Standard (non-streaming) request
// ---------------------------------------------------------------------------

/**
 * POST /meetings/{meetingId}/chat
 * Returns the complete answer once the LLM finishes.
 */
export async function askQuestion(
  meetingId: number,
  question: string,
  signal?: AbortSignal
): Promise<ChatResponse> {
  try {
    const body: ChatRequest = { question };
    const response = await intelligenceClient.post<ChatResponse>(
      `/meetings/${meetingId}/chat`,
      body,
      { signal }
    );
    return response.data;
  } catch (error) {
    if ((error as Error)?.name === "CanceledError") {
      throw new Error("Generation cancelled.");
    }
    throw new Error(normalizeChatError(error));
  }
}

// ---------------------------------------------------------------------------
// Streaming request
// ---------------------------------------------------------------------------

/**
 * Callbacks supplied by the hook for incremental token updates.
 */
export interface StreamCallbacks {
  /** Called with each new token chunk as it arrives */
  onToken: (token: string) => void;
  /** Called once the stream closes successfully with the final source list */
  onDone: (sources: readonly ChatSource[]) => void;
  /** Called on any error (the caller should fall back to askQuestion) */
  onError: (message: string) => void;
}

/**
 * POST /meetings/{meetingId}/chat/stream
 *
 * Uses the Fetch API (not axios) so we can read the response body as a
 * ReadableStream of SSE lines.
 *
 * Expected SSE format (one JSON object per line, prefixed with "data: "):
 *   data: {"type":"token","content":"Hello"}
 *   data: {"type":"done","sources":[...]}
 *   data: [DONE]
 *
 * Falls back gracefully — the caller (useChat) wraps this in a try/catch
 * and calls askQuestion when this throws.
 *
 * @returns true if streaming completed successfully, false if backend
 *          returned a non-2xx or the stream format was unexpected.
 */
export async function streamQuestion(
  meetingId: number,
  question: string,
  callbacks: StreamCallbacks,
  signal: AbortSignal
): Promise<boolean> {
  // Get JWT from localStorage (same as intelligenceClient interceptor)
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("access_token")
      : null;

  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/meetings/${meetingId}/chat/stream`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ question } satisfies ChatRequest),
        signal,
      }
    );
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      callbacks.onError("Generation cancelled.");
      return false;
    }
    // Network error or endpoint doesn't exist — fall back to standard
    return false;
  }

  // Non-2xx → fall back to standard endpoint
  if (!response.ok) return false;

  const contentType = response.headers.get("content-type") ?? "";
  // If backend returns JSON (non-streaming), parse and call onDone directly
  if (contentType.includes("application/json")) {
    try {
      const data = (await response.json()) as ChatResponse;
      callbacks.onToken(data.answer);
      callbacks.onDone(data.sources ?? []);
      return true;
    } catch {
      return false;
    }
  }

  // Parse SSE stream
  if (!response.body) return false;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const sources: ChatSource[] = [];

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      // Keep incomplete last line in buffer
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === ": keep-alive") continue;
        if (trimmed === "data: [DONE]") {
          callbacks.onDone(sources);
          return true;
        }
        if (!trimmed.startsWith("data: ")) continue;

        const payload = trimmed.slice(6);
        try {
          const parsed = JSON.parse(payload) as {
            type: "token" | "done" | "error";
            content?: string;
            sources?: ChatSource[];
            message?: string;
          };

          if (parsed.type === "token" && parsed.content) {
            callbacks.onToken(parsed.content);
          } else if (parsed.type === "done") {
            for (const s of parsed.sources ?? []) sources.push(s);
            callbacks.onDone(sources);
            return true;
          } else if (parsed.type === "error") {
            callbacks.onError(parsed.message ?? "Streaming error.");
            return false;
          }
        } catch {
          // Malformed JSON line — skip
        }
      }
    }
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      callbacks.onError("Generation cancelled.");
      return false;
    }
    // Any other read error → fall back
    return false;
  } finally {
    reader.releaseLock();
  }

  // Stream ended without [DONE] — treat buffered sources as final
  callbacks.onDone(sources);
  return true;
}

// ---------------------------------------------------------------------------
// Re-export meeting metadata helper
// ---------------------------------------------------------------------------

export { getMeetingMetadata } from "@/services/intelligence.service";
