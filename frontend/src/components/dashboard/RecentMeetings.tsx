import React from "react";
import { useRouter } from "next/navigation";
import { Video, ChevronRight, RotateCcw, ArrowRight } from "lucide-react";
import { Meeting } from "@/types";
import MeetingStatusBadge from "./MeetingStatusBadge";

interface RecentMeetingsProps {
  meetings: Meeting[];
  onRetry: (meetingId: number) => Promise<void>;
  retryingId?: number | null;
}

function formatDate(iso: string) {
  if (!iso) return "N/A";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function RecentMeetings({ meetings, onRetry, retryingId }: RecentMeetingsProps) {
  const router = useRouter();

  const recentList = [...meetings]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  return (
    <div
      className="animate-fade-up delay-300"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "18px",
        padding: "1.5rem",
        marginBottom: "2rem",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "1.25rem",
        }}
      >
        <div>
          <h3
            style={{
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 700,
              fontSize: "1.05rem",
              color: "var(--text-primary)",
              margin: 0,
            }}
          >
            Recent Meetings
          </h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", margin: "0.2rem 0 0" }}>
            Overview of your latest meetings and processing status
          </p>
        </div>

        <button
          onClick={() => router.push("/meetings")}
          style={{
            background: "none",
            border: "none",
            color: "var(--color-brand-light)",
            fontSize: "0.85rem",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.25rem",
          }}
        >
          View All <ChevronRight size={15} />
        </button>
      </div>

      {recentList.length === 0 ? (
        <div
          style={{
            padding: "2.5rem",
            textAlign: "center",
            color: "var(--text-muted)",
            fontSize: "0.9rem",
          }}
        >
          No recent meetings available. Click &quot;+ Upload Meeting&quot; to get started.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {recentList.map((m) => {
            const isFailed = m.status?.toLowerCase() === "failed";
            const isCompleted = [
              "completed",
              "summary_ready",
              "embedding_complete",
              "ocr_complete",
            ].includes(m.status?.toLowerCase());
            const isRetryingThis = retryingId === m.id;

            return (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0.9rem 1.25rem",
                  background: "var(--bg-card-inner)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "14px",
                  gap: "1rem",
                  transition: "all 150ms ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--bg-card-hover)";
                  e.currentTarget.style.borderColor = "rgba(107, 70, 255, 0.15)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "var(--bg-card-inner)";
                  e.currentTarget.style.borderColor = "var(--border-subtle)";
                }}
              >
                {/* Meeting info */}
                <div
                  style={{ display: "flex", alignItems: "center", gap: "0.875rem", cursor: "pointer", flex: 1, minWidth: 0 }}
                  onClick={() => router.push(`/meetings/${m.id}`)}
                >
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "12px",
                      background: isFailed
                        ? "rgba(248, 113, 113, 0.12)"
                        : isCompleted
                        ? "rgba(52, 211, 153, 0.12)"
                        : "rgba(107, 70, 255, 0.12)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Video
                      size={18}
                      color={isFailed ? "#F87171" : isCompleted ? "#34D399" : "#A78BFA"}
                    />
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <p
                      style={{
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        fontSize: "0.9rem",
                        margin: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {m.title}
                    </p>
                    <p
                      style={{
                        color: "var(--text-muted)",
                        fontSize: "0.75rem",
                        margin: "0.2rem 0 0",
                      }}
                    >
                      Created {formatDate(m.created_at)}
                      {m.mime_type ? ` • ${m.mime_type.split("/")[1] || m.mime_type}` : ""}
                    </p>
                  </div>
                </div>

                {/* Status and Action */}
                <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexShrink: 0 }}>
                  <MeetingStatusBadge status={m.status} />

                  {isFailed ? (
                    <button
                      id={`retry-btn-${m.id}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        await onRetry(m.id);
                      }}
                      disabled={isRetryingThis}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.4rem",
                        padding: "0.4rem 0.85rem",
                        borderRadius: "8px",
                        background: "rgba(248, 113, 113, 0.12)",
                        border: "1px solid rgba(248, 113, 113, 0.3)",
                        color: "#F87171",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: isRetryingThis ? "not-allowed" : "pointer",
                        transition: "all 150ms ease",
                      }}
                      onMouseEnter={(e) => {
                        if (!isRetryingThis) e.currentTarget.style.background = "rgba(248, 113, 113, 0.25)";
                      }}
                      onMouseLeave={(e) => {
                        if (!isRetryingThis) e.currentTarget.style.background = "rgba(248, 113, 113, 0.12)";
                      }}
                    >
                      <RotateCcw size={13} className={isRetryingThis ? "animate-spin" : ""} />
                      {isRetryingThis ? "Retrying..." : "Retry"}
                    </button>
                  ) : isCompleted ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/meetings/${m.id}`);
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        padding: "0.4rem 0.85rem",
                        borderRadius: "8px",
                        background: "rgba(107, 70, 255, 0.12)",
                        border: "1px solid rgba(107, 70, 255, 0.25)",
                        color: "#A78BFA",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 150ms ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "rgba(107, 70, 255, 0.22)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "rgba(107, 70, 255, 0.12)";
                      }}
                    >
                      View Intelligence <ArrowRight size={13} />
                    </button>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/meetings/${m.id}`);
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.25rem",
                        padding: "0.4rem 0.75rem",
                        borderRadius: "8px",
                        background: "rgba(255, 255, 255, 0.05)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                        color: "var(--text-secondary)",
                        fontSize: "0.78rem",
                        fontWeight: 500,
                        cursor: "pointer",
                      }}
                    >
                      Open <ChevronRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
