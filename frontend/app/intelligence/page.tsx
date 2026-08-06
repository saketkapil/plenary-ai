/**
 * app/intelligence/page.tsx
 *
 * Next.js App Router page for the Meeting Intelligence Dashboard.
 * This is the entry point for the /intelligence route.
 *
 * Responsibilities:
 *   - Read meetingId from URL search params (?meetingId=123)
 *   - Wrap IntelligenceDashboard in QueryClientProvider
 *   - Guard against missing or invalid meetingId
 *   - Provide minimal page-level layout (background, scroll)
 *
 * This page does NOT own:
 *   - Global sidebar or navigation (owned by Member 1)
 *   - Authentication guards (owned by Member 1)
 *   - Global layout wrapper (owned by Member 1)
 *
 * Usage:
 *   /intelligence?meetingId=42
 */

"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertCircle, Brain } from "lucide-react";
import { Button } from "@/components/ui/button";
import IntelligenceDashboard from "@/components/intelligence/IntelligenceDashboard";

// ---------------------------------------------------------------------------
// QueryClient — scoped to this module, not global
// ---------------------------------------------------------------------------

/**
 * Create a stable QueryClient for this page.
 * Defined at module level to survive React strict mode double-renders.
 */
function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Prevent refetch on window focus for intelligence data
        refetchOnWindowFocus: false,
        // Treat errors as thrown — handled per-component
        throwOnError: false,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient(): QueryClient {
  if (typeof window === "undefined") {
    // Server: always create a new client
    return makeQueryClient();
  }
  // Browser: reuse or create
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}

// ---------------------------------------------------------------------------
// Error states
// ---------------------------------------------------------------------------

function MissingMeetingIdError() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
        <AlertCircle className="h-7 w-7 text-red-500" aria-hidden="true" />
      </div>
      <div className="text-center max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          No meeting selected
        </h2>
        <p className="text-sm text-slate-500 leading-relaxed">
          A meeting ID is required to display intelligence. Navigate to a
          meeting and open the Intelligence view from there.
        </p>
      </div>
      <Button
        variant="outline"
        onClick={() => window.history.back()}
        className="border-slate-200 text-slate-600 hover:bg-slate-50"
        aria-label="Go back to previous page"
      >
        Go back
      </Button>
    </div>
  );
}

function InvalidMeetingIdError({ raw }: { raw: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4">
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
        aria-label="Go back to previous page"
      >
        Go back
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading fallback — shown while Suspense resolves useSearchParams
// ---------------------------------------------------------------------------

function PageLoadingFallback() {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
      role="status"
      aria-label="Loading meeting intelligence"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 shadow-sm">
        <Brain className="h-6 w-6 text-white" aria-hidden="true" />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-slate-600">
          Loading intelligence…
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Connecting to AI analysis engine
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inner page — reads search params (must be inside Suspense)
// ---------------------------------------------------------------------------

function IntelligencePageInner() {
  const searchParams = useSearchParams();
  const rawId = searchParams.get("meetingId");

  // Guard: missing param
  if (!rawId) {
    return <MissingMeetingIdError />;
  }

  // Guard: invalid param
  const meetingId = Number(rawId);
  if (!Number.isInteger(meetingId) || meetingId <= 0) {
    return <InvalidMeetingIdError raw={rawId} />;
  }

  return <IntelligenceDashboard meetingId={meetingId} />;
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

/**
 * IntelligencePage
 *
 * Next.js App Router page component.
 * Wraps the intelligence module in its own QueryClientProvider and Suspense
 * boundary so it integrates cleanly without affecting global state.
 *
 * Route: /intelligence?meetingId={id}
 */
export default function IntelligencePage() {
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      {/*
       * Suspense is required because useSearchParams() triggers a React
       * Suspense boundary in Next.js App Router when used client-side.
       */}
      <Suspense fallback={<PageLoadingFallback />}>
        <main
          className="min-h-screen bg-slate-50"
          aria-label="Meeting Intelligence Dashboard"
        >
          <IntelligencePageInner />
        </main>
      </Suspense>
    </QueryClientProvider>
  );
}
