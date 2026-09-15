"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api, getErrorMessage } from "@/lib/api";
import { Meeting } from "@/types";
import {
  Search,
  Loader2,
  Calendar,
  ChevronRight,
  Sparkles,
  X,
  FileAudio,
  ArrowRight,
} from "lucide-react";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { MeetingStatusBadge } from "@/components/ui/badge-variants";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonMeetingCard } from "@/components/ui/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion } from "motion/react";

const SUGGESTED_QUERIES = [
  "Strategic Roadmap",
  "Action Items",
  "Budget & Financials",
  "Architecture Design",
  "Release Milestone",
];

function SearchInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQ = searchParams?.get("q") || "";

  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState<Meeting[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const doSearch = async (q: string) => {
    if (!q.trim()) return;
    setIsLoading(true);
    setError("");
    try {
      const { data } = await api.get("/search", { params: { q: q.trim(), limit: 50 } });
      setResults(data.results || []);
      setTotal(data.total || 0);
      setHasSearched(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialQ) doSearch(initialQ);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    doSearch(query);
    router.replace(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const handleSuggestionClick = (suggestion: string) => {
    setQuery(suggestion);
    doSearch(suggestion);
    router.replace(`/search?q=${encodeURIComponent(suggestion)}`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Search & AI Intelligence", href: "/search", isActive: true },
        ]}
      />

      {/* Header */}
      <BlurFade delay={0.02} inView={false}>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Sparkles className="h-3 w-3 text-amber-500" />
              Semantic Search
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)] tracking-tight">
            Search Workspace Intelligence
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Query transcripts, executive summaries, decisions, and discussions across all meetings
          </p>
        </div>
      </BlurFade>

      {/* Search Input Box */}
      <BlurFade delay={0.05} inView={false}>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative group">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-[var(--text-muted)] group-focus-within:text-amber-500 transition-colors">
              <Search className="h-5 w-5" />
            </div>
            <Input
              id="search-input"
              type="text"
              placeholder="Search meetings, topics, speakers, or decisions..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
              className="h-12 sm:h-14 rounded-2xl pl-12 pr-28 text-sm sm:text-base border-[var(--border-color)] bg-[var(--bg-card)] focus:border-amber-500 focus:shadow-[0_0_30px_rgba(217,119,6,0.15)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all shadow-sm"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <Button
                type="submit"
                disabled={!query.trim() || isLoading}
                size="sm"
                className="bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold h-8 sm:h-9 px-3 sm:px-4 rounded-xl shadow-md shadow-red-950/30 cursor-pointer active:scale-[0.98]"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-amber-200" /> : "Search"}
              </Button>
            </div>
          </div>

          {/* Suggestion Chips */}
          <div className="flex items-center gap-2 overflow-x-auto py-1">
            <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">Suggested:</span>
            {SUGGESTED_QUERIES.map((suggestion) => (
              <motion.button
                key={suggestion}
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.15 }}
                onClick={() => handleSuggestionClick(suggestion)}
                className="rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-1 text-xs text-[var(--text-secondary)] hover:border-amber-500/40 hover:bg-amber-500/10 hover:text-amber-500 whitespace-nowrap transition-colors shadow-sm cursor-pointer"
              >
                {suggestion}
              </motion.button>
            ))}
          </div>
        </form>
      </BlurFade>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Results Section */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <SkeletonMeetingCard key={i} />
          ))}
        </div>
      ) : hasSearched && results.length === 0 ? (
        <div className="py-8">
          <EmptyState
            variant="search"
            title={`No results found for "${query}"`}
            description="Try using different keywords, checking for spelling errors, or browsing the full meetings list."
            action={{
              label: "View All Meetings",
              onClick: () => router.push("/meetings"),
              variant: "outline",
            }}
          />
        </div>
      ) : hasSearched ? (
        <BlurFade delay={0.08} inView={false}>
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                Found <strong>{total}</strong> result{total !== 1 ? "s" : ""}
              </span>
            </div>

            <div className="space-y-3">
              {results.map((meeting) => (
                <motion.div
                  key={meeting.id}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => router.push(`/meetings/${meeting.id}`)}
                  className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 transition-all hover:border-amber-500/40 hover:bg-amber-500/5 cursor-pointer shadow-sm"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-500 group-hover:border-amber-500/30 group-hover:scale-105 transition-all flex-shrink-0 mt-0.5 sm:mt-0">
                      <FileAudio className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] group-hover:text-amber-500 transition-colors truncate">
                          {meeting.title}
                        </h3>
                        <MeetingStatusBadge status={meeting.status} size="sm" />
                      </div>
                      {meeting.description && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2 leading-relaxed">
                          {meeting.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] mt-2 font-mono">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(meeting.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 self-end sm:self-auto text-xs font-semibold text-amber-500 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>Open Workspace</span>
                    <ChevronRight className="h-4 w-4" />
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </BlurFade>
      ) : (
        /* Initial State */
        <div className="py-12">
          <EmptyState
            variant="ai"
            title="Intelligent Workspace Search"
            description="Type a question or keywords to search transcripts, speaker dialogues, action items, and executive summaries across all your recorded sessions."
            action={{
              label: "Explore Meetings Library",
              onClick: () => router.push("/meetings"),
              variant: "outline",
            }}
          />
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading search...</div>}>
      <SearchInner />
    </Suspense>
  );
}
