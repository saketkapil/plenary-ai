import React from "react";
import { Upload, Video } from "lucide-react";

interface EmptyMeetingsProps {
  onUploadClick: () => void;
}

export default function EmptyMeetings({ onUploadClick }: EmptyMeetingsProps) {
  return (
    <div
      className="animate-fade-up"
      style={{
        background: "rgba(255, 255, 255, 0.02)",
        border: "1px dashed rgba(107, 70, 255, 0.25)",
        borderRadius: "20px",
        padding: "3.5rem 2rem",
        textAlign: "center",
        maxWidth: "600px",
        margin: "2rem auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: "64px",
          height: "64px",
          borderRadius: "20px",
          background: "rgba(107, 70, 255, 0.12)",
          border: "1px solid rgba(107, 70, 255, 0.25)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: "1.25rem",
        }}
      >
        <Video size={30} color="#A78BFA" />
      </div>

      <h3
        style={{
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontWeight: 700,
          fontSize: "1.25rem",
          color: "var(--text-primary)",
          margin: "0 0 0.5rem",
        }}
      >
        No meetings yet
      </h3>

      <p
        style={{
          color: "var(--text-muted)",
          fontSize: "0.9rem",
          lineHeight: "1.6",
          maxWidth: "420px",
          margin: "0 0 1.75rem",
        }}
      >
        Upload your first meeting and let Plenary turn it into actionable intelligence.
      </p>

      <button
        id="empty-state-upload-btn"
        onClick={onUploadClick}
        className="btn-primary"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.6rem",
          padding: "0.8rem 1.6rem",
          borderRadius: "12px",
          fontSize: "0.9rem",
          fontWeight: 700,
          cursor: "pointer",
          boxShadow: "0 8px 24px rgba(107, 70, 255, 0.3)",
        }}
      >
        <Upload size={18} /> Upload Meeting
      </button>
    </div>
  );
}
