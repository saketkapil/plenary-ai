/**
 * types/chat.ts
 *
 * Canonical TypeScript interfaces for the AI Chat module (Module 7).
 *
 * API endpoint:
 *   POST /meetings/{meetingId}/chat
 *   Request:  { question: string }          (max 2000 chars)
 *   Response: { answer: string, sources: ChatSourceResponse[] }
 */

// ---------------------------------------------------------------------------
// API types — mirrors backend schemas/chat.py exactly
// ---------------------------------------------------------------------------

/** Request body for POST /meetings/{id}/chat */
export interface ChatRequest {
  readonly question: string;
}

/** A single transcript chunk used to ground the answer */
export interface ChatSource {
  readonly speaker: string | null;
  readonly start_time: number | null;
  readonly end_time: number | null;
  readonly score: number;
}

/** Response body from POST /meetings/{id}/chat */
export interface ChatResponse {
  readonly answer: string;
  readonly sources: readonly ChatSource[];
}

// ---------------------------------------------------------------------------
// UI message types
// ---------------------------------------------------------------------------

export type MessageRole = "user" | "assistant" | "system";

export type MessageStatus = "sending" | "success" | "error";

/** A single message in the conversation history */
export interface ChatMessage {
  /** Stable client-side ID (uuid or timestamp-based) */
  readonly id: string;
  readonly role: MessageRole;
  readonly content: string;
  readonly timestamp: Date;
  readonly status: MessageStatus;
  /** Only present on assistant messages */
  readonly sources?: readonly ChatSource[];
  /** Only present on error messages */
  readonly errorMessage?: string;
}

// ---------------------------------------------------------------------------
// Chat state
// ---------------------------------------------------------------------------

export interface ChatState {
  readonly messages: readonly ChatMessage[];
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------

/** Possible states of a streaming response */
export type StreamStatus = "idle" | "streaming" | "done" | "error" | "aborted";

// ---------------------------------------------------------------------------
// Conversation history (localStorage)
// ---------------------------------------------------------------------------

/** Shape stored in localStorage per meeting */
export interface PersistedConversation {
  readonly meetingId: number;
  readonly messages: readonly PersistedMessage[];
  readonly savedAt: string; // ISO
}

/** Serialisable version of ChatMessage (Date → string) */
export interface PersistedMessage {
  readonly id: string;
  readonly role: MessageRole;
  readonly content: string;
  readonly timestamp: string; // ISO
  readonly status: MessageStatus;
  readonly sources?: readonly ChatSource[];
  readonly errorMessage?: string;
}

// ---------------------------------------------------------------------------
// Quick actions
// ---------------------------------------------------------------------------

export type QuickActionKind = "copy" | "regenerate" | "thumbs_up" | "thumbs_down" | "share";

export interface QuickActionFeedback {
  readonly messageId: string;
  readonly kind: QuickActionKind;
}

// ---------------------------------------------------------------------------
// Extended hook return
// ---------------------------------------------------------------------------

export interface UseChatReturn {
  /** Full conversation history */
  readonly messages: readonly ChatMessage[];
  /** True while an AI response is in flight */
  readonly isLoading: boolean;
  /** True specifically while streaming tokens */
  readonly isStreaming: boolean;
  /** Error from the last failed request, or null */
  readonly errorMessage: string | null;
  /** Current value of the input field */
  readonly inputValue: string;
  /** Update the input field value */
  readonly setInputValue: (value: string) => void;
  /** Send the current inputValue as a message */
  readonly sendMessage: () => Promise<void>;
  /** Send a specific question string (used for example prompts) */
  readonly sendQuestion: (question: string) => Promise<void>;
  /** Abort an in-flight streaming request */
  readonly abortGeneration: () => void;
  /** Regenerate the last AI response */
  readonly regenerateLast: () => Promise<void>;
  /** Clear the entire conversation history (also clears localStorage) */
  readonly clearConversation: () => void;
  /** Retry the last failed message */
  readonly retryLast: () => Promise<void>;
  /** Whether there is a failed message that can be retried */
  readonly canRetry: boolean;
  /** Whether a streaming generation can be aborted */
  readonly canAbort: boolean;
  /** Meeting title for header display */
  readonly meetingTitle: string;
  /** Character count of current input */
  readonly charCount: number;
  /** Maximum allowed characters */
  readonly maxChars: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const MAX_QUESTION_LENGTH = 2000;

/** localStorage key prefix per meeting */
export const HISTORY_KEY_PREFIX = "plenary_chat_";

/** Example prompts shown in empty state */
export const EXAMPLE_PROMPTS = [
  "What were the main decisions made in this meeting?",
  "Who are the action item owners and what are their tasks?",
  "What risks were identified and how should they be mitigated?",
  "Summarize the key points discussed by each speaker.",
  "What follow-up items need to be completed before the next meeting?",
  "What was the overall sentiment and meeting effectiveness?",
] as const;
