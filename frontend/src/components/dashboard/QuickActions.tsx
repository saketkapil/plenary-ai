import React from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, FolderOpen } from "lucide-react";

interface QuickActionsProps {
  onOpenUpload: () => void;
  onOpenCreate: () => void;
}

export default function QuickActions({ onOpenUpload, onOpenCreate }: QuickActionsProps) {
  const router = useRouter();

  return (
    <div
      className="animate-fade-up"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.85rem",
        marginBottom: "2rem",
        flexWrap: "wrap",
      }}
    >
      {/* Upload Meeting Button */}
      <button
        id="quick-action-upload"
        onClick={onOpenUpload}
        className="btn-primary"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.6rem",
          padding: "0.75rem 1.4rem",
          borderRadius: "14px",
          fontSize: "0.9rem",
          fontWeight: 700,
          boxShadow: "0 8px 24px rgba(107, 70, 255, 0.3)",
          cursor: "pointer",
        }}
      >
        <Upload size={17} /> + Upload Meeting
      </button>

      {/* Create Meeting Button */}
      <button
        id="quick-action-create"
        onClick={onOpenCreate}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.75rem 1.3rem",
          borderRadius: "14px",
          background: "rgba(255, 255, 255, 0.05)",
          border: "1px solid rgba(107, 70, 255, 0.2)",
          color: "var(--text-primary)",
          fontSize: "0.9rem",
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 200ms ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(107, 70, 255, 0.12)";
          e.currentTarget.style.borderColor = "rgba(107, 70, 255, 0.35)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
          e.currentTarget.style.borderColor = "rgba(107, 70, 255, 0.2)";
        }}
      >
        <Plus size={17} color="#A78BFA" /> Create Meeting
      </button>

      {/* View All Meetings Button */}
      <button
        id="quick-action-view-all"
        onClick={() => router.push("/meetings")}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.75rem 1.3rem",
          borderRadius: "14px",
          background: "rgba(255, 255, 255, 0.03)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          color: "var(--text-secondary)",
          fontSize: "0.9rem",
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 200ms ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(255, 255, 255, 0.07)";
          e.currentTarget.style.color = "var(--text-primary)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(255, 255, 255, 0.03)";
          e.currentTarget.style.color = "var(--text-secondary)";
        }}
      >
        <FolderOpen size={17} /> View All Meetings
      </button>
    </div>
  );
}
