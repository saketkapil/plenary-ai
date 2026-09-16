import React from "react";
import { MeetingStatus } from "@/types";

interface MeetingStatusBadgeProps {
  status: MeetingStatus | string;
  size?: "sm" | "md";
}

interface StatusConfig {
  label: string;
  className: string;
  dotColor: string;
}

export function getStatusBadgeConfig(status: string): StatusConfig {
  const normalized = (status || "").toLowerCase();

  switch (normalized) {
    case "created":
    case "pending":
      return { label: "Created", className: "badge-created", dotColor: "#94A3B8" };
    case "completed":
      return { label: "Completed", className: "badge-completed", dotColor: "#34D399" };
    case "summary_ready":
      return { label: "Summary Ready", className: "badge-completed", dotColor: "#34D399" };
    case "embedding_complete":
      return { label: "Embedding Complete", className: "badge-completed", dotColor: "#34D399" };
    case "ocr_complete":
      return { label: "Processing completed", className: "badge-completed", dotColor: "#34D399" };
    case "processing":
      return { label: "Processing...", className: "badge-processing", dotColor: "#FBBF24" };
    case "transcribing":
      return { label: "Transcribing...", className: "badge-processing", dotColor: "#FBBF24" };
    case "diarizing":
      return { label: "Diarizing...", className: "badge-processing", dotColor: "#FBBF24" };
    case "ocr_processing":
      return { label: "OCR Processing...", className: "badge-processing", dotColor: "#FBBF24" };
    case "chunking":
      return { label: "Chunking...", className: "badge-processing", dotColor: "#FBBF24" };
    case "embedding":
      return { label: "Generating Embeddings...", className: "badge-processing", dotColor: "#FBBF24" };
    case "queued":
      return { label: "Queued", className: "badge-queued", dotColor: "#A78BFA" };
    case "uploaded":
      return { label: "Uploaded", className: "badge-uploaded", dotColor: "#60A5FA" };
    case "failed":
      return { label: "Processing failed", className: "badge-failed", dotColor: "#F87171" };
    default:
      return { label: status || "Unknown", className: "badge-uploaded", dotColor: "#60A5FA" };
  }
}

export default function MeetingStatusBadge({ status, size = "md" }: MeetingStatusBadgeProps) {
  const config = getStatusBadgeConfig(status);

  return (
    <span
      className={`badge ${config.className}`}
      style={{
        fontSize: size === "sm" ? "0.75rem" : "0.82rem",
        padding: size === "sm" ? "0.2rem 0.6rem" : "0.35rem 0.8rem",
        display: "inline-flex",
        alignItems: "center",
        gap: "0.4rem",
        borderRadius: "999px",
        fontWeight: 600,
      }}
    >
      <span
        style={{
          width: "6px",
          height: "6px",
          borderRadius: "50%",
          backgroundColor: config.dotColor,
          display: "inline-block",
          flexShrink: 0,
        }}
      />
      {config.label}
    </span>
  );
}
