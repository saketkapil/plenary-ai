import React from "react";
import { useRouter } from "next/navigation";
import { Video, Activity, CheckCircle2, AlertCircle } from "lucide-react";
import { Meeting } from "@/types";

interface DashboardStatsProps {
  meetings: Meeting[];
  isLoading: boolean;
}

export default function DashboardStats({ meetings, isLoading }: DashboardStatsProps) {
  const router = useRouter();

  const totalCount = meetings.length;
  const processingCount = meetings.filter((m) =>
    ["processing", "queued", "transcribing", "diarizing", "embedding", "uploaded", "ocr_processing", "chunking"].includes(
      m.status?.toLowerCase()
    )
  ).length;

  const completedCount = meetings.filter((m) =>
    ["completed", "summary_ready", "embedding_complete", "ocr_complete"].includes(m.status?.toLowerCase())
  ).length;

  const failedCount = meetings.filter((m) => m.status?.toLowerCase() === "failed").length;

  const cards = [
    {
      label: "Total Meetings",
      count: totalCount,
      icon: Video,
      color: "#6B46FF",
      filterPath: "/meetings",
    },
    {
      label: "Processing",
      count: processingCount,
      icon: Activity,
      color: "#FBBF24",
      filterPath: "/meetings?status=processing",
    },
    {
      label: "Completed",
      count: completedCount,
      icon: CheckCircle2,
      color: "#34D399",
      filterPath: "/meetings?status=completed",
    },
    {
      label: "Needs Attention",
      count: failedCount,
      icon: AlertCircle,
      color: "#F87171",
      filterPath: "/meetings?status=failed",
    },
  ];

  return (
    <div
      className="animate-fade-up delay-100"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: "1rem",
        marginBottom: "2rem",
      }}
    >
      {cards.map((card) => (
        <div
          key={card.label}
          onClick={() => router.push(card.filterPath)}
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "16px",
            padding: "1.25rem 1.5rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            cursor: "pointer",
            transition: "all 200ms ease",
            position: "relative",
            overflow: "hidden",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = "rgba(107, 70, 255, 0.25)";
            e.currentTarget.style.transform = "translateY(-2px)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "var(--bg-card)";
            e.currentTarget.style.borderColor = "var(--border-color)";
            e.currentTarget.style.transform = "";
          }}
        >
          <div>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.75rem",
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                margin: 0,
              }}
            >
              {card.label}
            </p>
            <p
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 800,
                fontSize: "1.8rem",
                color: "var(--text-primary)",
                margin: "0.2rem 0 0",
              }}
            >
              {isLoading ? "—" : card.count}
            </p>
          </div>

          <div
            style={{
              width: "46px",
              height: "46px",
              borderRadius: "14px",
              background: `${card.color}15`,
              border: `1px solid ${card.color}30`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <card.icon size={22} color={card.color} />
          </div>
        </div>
      ))}
    </div>
  );
}
