/**
 * app/chat/page.tsx
 *
 * Next.js App Router page for the AI Chat Assistant.
 * Route: /chat?meetingId={id}
 *
 * Responsibilities:
 *   - Read meetingId from URL search params
 *   - Provide a scoped QueryClientProvider
 *   - Guard invalid / missing meetingId
 *   - Render ChatLayout inside a Suspense boundary
 *
 * Does NOT own:
 *   - Global nav / sidebar  (Member 1)
 *   - Auth guards           (Member 1)
 *   - Global layout         (Member 1)
 */

"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import ChatLayout from "@/components/chat/ChatLayout";

// ---------------------------------------------------------------------------
// QueryClient — scoped to this page (singleton pattern)
// ---------------------------------------------------------------------------

function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        throwOnError: false,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient(): QueryClient {
  if (typeof window === "undefined") return makeQueryClient();
  if (!browserQueryClient) browserQueryClient = makeQueryClient();
  return browserQueryClient;
}

// ---------------------------------------------------------------------------
// Guard states
// ---------------------------------------------------------------------------

function MissingMeetingId() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
        <AlertCircle className="h-7 w-7 text-red-500" aria-hidden="true" />
      </div>
      <div className="text-center max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          No meeting selected
        </h2>
        <p className="text-sm text-slate-500 leading-relaxed">
          A meeting ID is required to start a chat. Navigate to a meeting
          and open the AI Assistant from there.
        </p>
      </div>
      <Button
        variant="outline"
        onClick={() => window.history.back()}
        className="border-slate-200 text-slate-600 hover:bg-slate-50"
      >
        Go back
      </Button>
    </div>
  );
}

function InvalidMeetingId({ raw }: { raw: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50">
        <AlertCircle className="h-7 w-7 text-amber-500" aria-hidden="true" />
      </div>
      <div className="text-center max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          Invalid meeting ID
        </h2>
        <p className="text-sm text-slate-500 leading-relaxed">
          The meeting ID{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
            {raw}
          </code>{" "}
          is not valid. Meeting IDs must be positive integers.
        </p>
      </div>
      <Button
        variant="outline"
        onClick={() => window.history.back()}
        className="border-slate-200 text-slate-600 hover:bg-slate-50"
      >
        Go back
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading fallback
// ---------------------------------------------------------------------------

function PageLoadingFallback() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50"
      role="status"
      aria-label="Loading chat"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg">
        <Sparkles className="h-6 w-6 text-white" aria-hidden="true" />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-slate-600">Loading AI Assistant…</p>
        <p className="mt-1 text-xs text-slate-400">Connecting to meeting</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inner page — reads search params (must be inside Suspense)
// ---------------------------------------------------------------------------

function ChatPageInner() {
  const searchParams = useSearchParams();
  const rawId = searchParams.get("meetingId");

  if (!rawId) return <MissingMeetingId />;

  const meetingId = Number(rawId);
  if (!Number.isInteger(meetingId) || meetingId <= 0) {
    return <InvalidMeetingId raw={rawId} />;
  }

  return <ChatLayout meetingId={meetingId} />;
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

/**
 * ChatPage
 * Route: /chat?meetingId={id}
 */
export default function ChatPage() {
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<PageLoadingFallback />}>
        <ChatPageInner />
      </Suspense>
    </QueryClientProvider>
  );
}
