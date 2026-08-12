import React from "react";
import { useRouter } from "next/navigation";
import { Loader2, ChevronRight } from "lucide-react";
import { Meeting } from "@/types";
import { getStatusBadgeConfig } from "./MeetingStatusBadge";

interface ProcessingProgressProps {
  processingMeetings: Meeting[];
}

export default function ProcessingProgress({ processingMeetings }: ProcessingProgressProps) {
  const router = useRouter();

  if (!processingMeetings || processingMeetings.length === 0) return null;

  return (
    <div
      className="animate-fade-up delay-200"
      style={{
        background: "rgba(251, 191, 36, 0.04)",
        border: "1px solid rgba(251, 191, 36, 0.2)",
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
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <Loader2 size={18} color="#FBBF24" style={{ animation: "spin 1s linear infinite" }} />
          <h3
            style={{
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 700,
              fontSize: "1rem",
              color: "var(--text-primary)",
              margin: 0,
            }}
          >
            Currently Processing ({processingMeetings.length})
          </h3>
        </div>
        <button
          onClick={() => router.push("/meetings?status=processing")}
          style={{
            background: "none",
            border: "none",
            color: "#FBBF24",
            fontSize: "0.8rem",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.25rem",
          }}
        >
          View Processing <ChevronRight size={14} />
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {processingMeetings.map((item) => {
          const badgeConfig = getStatusBadgeConfig(item.status);
          const progressPercent = Math.max(item.progress || 0, 5);

          return (
            <div
              key={item.id}
              onClick={() => router.push(`/meetings/${item.id}`)}
              style={{
                background: "var(--bg-card-inner)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "14px",
                padding: "1rem 1.25rem",
                cursor: "pointer",
                transition: "all 150ms ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--bg-card-hover)";
                e.currentTarget.style.borderColor = "rgba(251, 191, 36, 0.3)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "var(--bg-card-inner)";
                e.currentTarget.style.borderColor = "var(--border-subtle)";
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "0.5rem",
                }}
              >
                <span style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "0.9rem" }}>
                  {item.title}
                </span>
                <span style={{ color: "#FBBF24", fontWeight: 700, fontSize: "0.85rem" }}>
                  {item.progress || 0}%
                </span>
              </div>

              {/* Animated Progress Bar */}
              <div
                style={{
                  height: "6px",
                  background: "rgba(255, 255, 255, 0.08)",
                  borderRadius: "3px",
                  overflow: "hidden",
                  marginBottom: "0.5rem",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${progressPercent}%`,
                    background: "linear-gradient(90deg, #FBBF24, #F59E0B)",
                    borderRadius: "3px",
                    transition: "width 400ms ease-in-out",
                  }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", margin: 0 }}>
                  Stage: {badgeConfig.label}
                </p>
                <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Click to view details</span>
              </div>
            </div>
          );
        })}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
