"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api, getErrorMessage } from "@/lib/api";
import { Meeting } from "@/types";
import { Search, Loader2, Video, Calendar, ChevronRight } from "lucide-react";

function getStatusBadge(status: string) {
  const map: Record<string, { label: string; cls: string; dot: string }> = {
    completed:         { label: "Completed",  cls: "badge-completed",  dot: "#34D399" },
    summary_ready:     { label: "Ready",      cls: "badge-completed",  dot: "#34D399" },
    embedding_complete:{ label: "Ready",      cls: "badge-completed",  dot: "#34D399" },
    processing:        { label: "Processing", cls: "badge-processing", dot: "#FBBF24" },
    transcribing:      { label: "Processing", cls: "badge-processing", dot: "#FBBF24" },
    queued:            { label: "Queued",     cls: "badge-queued",     dot: "#A78BFA" },
    uploaded:          { label: "Uploaded",  cls: "badge-uploaded",   dot: "#60A5FA" },
    failed:            { label: "Failed",    cls: "badge-failed",     dot: "#F87171" },
  };
  const s = map[status] || { label: status, cls: "badge-uploaded", dot: "#60A5FA" };
  return (
    <span className={`badge ${s.cls}`}>
      <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: s.dot, display: "inline-block" }} />
      {s.label}
    </span>
  );
}

function SearchInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQ = searchParams.get("q") || "";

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
    doSearch(query);
    router.replace(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto" }}>
      <div className="animate-fade-up" style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: "1.6rem", color: "var(--text-primary)", margin: "0 0 0.5rem", letterSpacing: "-0.03em" }}>
          Search Meetings
        </h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>
          Full-text search across all your meeting titles and content
        </p>
      </div>

      {/* Search form */}
      <form onSubmit={handleSubmit} className="animate-fade-up delay-100" style={{ marginBottom: "2rem" }}>
        <div style={{ position: "relative" }}>
          <Search size={18} style={{ position: "absolute", left: "1.1rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
          <input
            id="search-input"
            type="text"
            placeholder="Search meetings, topics, speakers…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            style={{
              width: "100%",
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(107,70,255,0.25)",
              borderRadius: "14px",
              padding: "1rem 5rem 1rem 3rem",
              color: "var(--text-primary)",
              fontSize: "1rem",
              outline: "none",
              transition: "all 200ms ease",
            }}
            onFocus={(e) => { e.target.style.borderColor = "rgba(107,70,255,0.6)"; e.target.style.boxShadow = "0 0 0 3px rgba(107,70,255,0.1)"; }}
            onBlur={(e) => { e.target.style.borderColor = "rgba(107,70,255,0.25)"; e.target.style.boxShadow = "none"; }}
          />
          <button
            type="submit"
            disabled={isLoading || !query.trim()}
            style={{
              position: "absolute",
              right: "0.6rem",
              top: "50%",
              transform: "translateY(-50%)",
              padding: "0.5rem 1.1rem",
              background: "linear-gradient(135deg, #6B46FF, #9333EA)",
              border: "none",
              borderRadius: "10px",
              color: "white",
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 600,
              fontSize: "0.85rem",
              cursor: (isLoading || !query.trim()) ? "not-allowed" : "pointer",
              opacity: (isLoading || !query.trim()) ? 0.5 : 1,
              display: "flex",
              alignItems: "center",
              gap: "0.35rem",
            }}
          >
            {isLoading ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : <Search size={14} />}
            Search
          </button>
        </div>
      </form>

      {/* Error */}
      {error && (
        <div style={{ background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.2)", borderRadius: "12px", padding: "1rem", color: "#FCA5A5", marginBottom: "1.5rem", fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {/* Results */}
      {isLoading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}>
          <Loader2 size={28} color="#6B46FF" style={{ animation: "spin 0.8s linear infinite" }} />
        </div>
      ) : hasSearched ? (
        results.length === 0 ? (
          <div style={{ textAlign: "center", padding: "4rem 2rem" }}>
            <Search size={32} color="#6B46FF" style={{ opacity: 0.4, marginBottom: "1rem" }} />
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 0.4rem" }}>No results for &quot;{query}&quot;</p>
            <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>Try a different search term</p>
          </div>
        ) : (
          <div className="animate-fade-up">
            <p style={{ color: "var(--text-muted)", fontSize: "0.82rem", marginBottom: "1rem" }}>
              {total} result{total !== 1 ? "s" : ""} for &quot;{query}&quot;
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
              {results.map((meeting, i) => (
                <div
                  key={meeting.id}
                  style={{
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid rgba(107,70,255,0.1)",
                    borderRadius: "12px",
                    padding: "1rem 1.25rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "1rem",
                    cursor: "pointer",
                    transition: "all 150ms ease",
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "rgba(107,70,255,0.06)"; (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(107,70,255,0.2)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "rgba(255,255,255,0.03)"; (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(107,70,255,0.1)"; }}
                  onClick={() => router.push(`/meetings/${meeting.id}`)}
                >
                  <div style={{ width: "38px", height: "38px", borderRadius: "10px", background: "rgba(107,70,255,0.12)", border: "1px solid rgba(107,70,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Video size={16} color="#A78BFA" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.2rem" }}>
                      <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: "0.875rem", color: "var(--text-primary)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {meeting.title}
                      </p>
                      {getStatusBadge(meeting.status)}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      {meeting.description && (
                        <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meeting.description}</p>
                      )}
                      <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.3rem", flexShrink: 0 }}>
                        <Calendar size={11} />{new Date(meeting.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                </div>
              ))}
            </div>
          </div>
        )
      ) : (
        <div style={{ textAlign: "center", padding: "4rem 2rem", opacity: 0.6 }}>
          <Search size={40} color="#6B46FF" style={{ marginBottom: "1rem", opacity: 0.3 }} />
          <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>Enter a search term above to find meetings</p>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}><div style={{ width: "32px", height: "32px", borderRadius: "50%", border: "3px solid rgba(107,70,255,0.2)", borderTopColor: "#6B46FF", animation: "spin 0.8s linear infinite" }} /><style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style></div>}>
      <SearchInner />
    </Suspense>
  );
}
