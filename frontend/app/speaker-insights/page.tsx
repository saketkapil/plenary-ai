/**
 * app/speaker-insights/page.tsx
 * Route: /speaker-insights?meetingId={id}
 */
"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertCircle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import SpeakerInsightsDashboard from "@/components/speaker-insights/SpeakerInsightsDashboard";

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, throwOnError: false } } });
}
let browserQC: QueryClient | undefined;
function getQC() {
  if (typeof window === "undefined") return makeQueryClient();
  if (!browserQC) browserQC = makeQueryClient();
  return browserQC;
}

function MissingId() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
        <AlertCircle className="h-7 w-7 text-red-500" aria-hidden="true" />
      </div>
      <div className="text-center max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">No meeting selected</h2>
        <p className="text-sm text-slate-500">A meeting ID is required to view speaker insights.</p>
      </div>
      <Button variant="outline" onClick={() => window.history.back()} className="border-slate-200 text-slate-600 hover:bg-slate-50">Go back</Button>
    </div>
  );
}

function InvalidId({ raw }: { raw: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50">
        <AlertCircle className="h-7 w-7 text-amber-500" aria-hidden="true" />
      </div>
      <div className="text-center max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">Invalid meeting ID</h2>
        <p className="text-sm text-slate-500">
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">{raw}</code> is not valid.
        </p>
      </div>
      <Button variant="outline" onClick={() => window.history.back()} className="border-slate-200 text-slate-600 hover:bg-slate-50">Go back</Button>
    </div>
  );
}

function LoadingFallback() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4" role="status" aria-label="Loading speaker insights">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 shadow-sm">
        <Users className="h-6 w-6 text-indigo-600" aria-hidden="true" />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-slate-600">Loading speaker insights…</p>
        <p className="mt-1 text-xs text-slate-400">Fetching meeting intelligence</p>
      </div>
    </div>
  );
}

function PageInner() {
  const searchParams = useSearchParams();
  const rawId = searchParams.get("meetingId");
  if (!rawId) return <MissingId />;
  const meetingId = Number(rawId);
  if (!Number.isInteger(meetingId) || meetingId <= 0) return <InvalidId raw={rawId} />;
  return <SpeakerInsightsDashboard meetingId={meetingId} />;
}

export default function SpeakerInsightsPage() {
  return (
    <QueryClientProvider client={getQC()}>
      <Suspense fallback={<LoadingFallback />}>
        <div className="min-h-screen bg-slate-50">
          <PageInner />
        </div>
      </Suspense>
    </QueryClientProvider>
  );
}
