import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface DashboardErrorProps {
  onRetry: () => void;
  message?: string;
}

export default function DashboardError({ onRetry, message }: DashboardErrorProps) {
  return (
    <div
      className="animate-fade-up"
      style={{
        background: "rgba(248, 113, 113, 0.05)",
        border: "1px solid rgba(248, 113, 113, 0.25)",
        borderRadius: "18px",
        padding: "2.5rem 2rem",
        textAlign: "center",
        maxWidth: "540px",
        margin: "3rem auto",
      }}
    >
      <div
        style={{
          width: "56px",
          height: "56px",
          borderRadius: "16px",
          background: "rgba(248, 113, 113, 0.12)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 1.25rem",
        }}
      >
        <AlertTriangle size={26} color="#F87171" />
      </div>

      <h3
        style={{
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontWeight: 700,
          fontSize: "1.15rem",
          color: "var(--text-primary)",
          margin: "0 0 0.5rem",
        }}
      >
        Unable to load your meetings
      </h3>

      <p
        style={{
          color: "var(--text-secondary)",
          fontSize: "0.875rem",
          margin: "0 0 1.5rem",
        }}
      >
        {message || "Please check your connection and try again."}
      </p>

      <button
        onClick={onRetry}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.7rem 1.4rem",
          borderRadius: "10px",
          background: "rgba(248, 113, 113, 0.15)",
          border: "1px solid rgba(248, 113, 113, 0.3)",
          color: "#F87171",
          fontSize: "0.85rem",
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 150ms ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(248, 113, 113, 0.25)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(248, 113, 113, 0.15)";
        }}
      >
        <RefreshCw size={15} /> Retry
      </button>
    </div>
  );
}
