/**
 * app/search/page.tsx
 * Route: /search
 */
"use client";

import React, { Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Search } from "lucide-react";
import SearchDashboard from "@/components/search/SearchDashboard";

function makeQC() {
  return new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, throwOnError: false } } });
}
let browserQC: QueryClient | undefined;
function getQC() {
  if (typeof window === "undefined") return makeQC();
  if (!browserQC) browserQC = makeQC();
  return browserQC;
}

function Fallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4" role="status">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 shadow-sm">
        <Search className="h-6 w-6 text-indigo-600" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-slate-600">Loading search…</p>
    </div>
  );
}

export default function SearchPage() {
  return (
    <QueryClientProvider client={getQC()}>
      <Suspense fallback={<Fallback />}>
        <div className="min-h-screen bg-slate-50">
          <SearchDashboard />
        </div>
      </Suspense>
    </QueryClientProvider>
  );
}
