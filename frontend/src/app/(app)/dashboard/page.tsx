"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useMeetings } from "@/hooks/useMeetings";
import { meetingService } from "@/services/meetingService";
import { Meeting } from "@/types";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import QuickActions from "@/components/dashboard/QuickActions";
import DashboardStats from "@/components/dashboard/DashboardStats";
import ProcessingProgress from "@/components/dashboard/ProcessingProgress";
import RecentMeetings from "@/components/dashboard/RecentMeetings";
import EmptyMeetings from "@/components/dashboard/EmptyMeetings";
import DashboardError from "@/components/dashboard/DashboardError";
import { Upload, X, Loader2, Plus } from "lucide-react";

// ── Upload / Create Modal ──────────────────────────────────────────────────
// ── Create Meeting Modal ───────────────────────────────────────────────────────
function CreateMeetingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (meeting: Meeting) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Meeting title is required");
      return;
    }
    setError("");
    setIsLoading(true);

    try {
      // Create meeting record metadata-only
      const newMeeting = await meetingService.createMeeting({
        title: title.trim(),
        description: description.trim() || undefined,
      });

      onCreated(newMeeting);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || "Failed to create meeting");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 200,
        padding: "1rem",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div
        className="animate-fade-up"
        style={{
          background: "rgba(20, 14, 40, 0.98)",
          border: "1px solid rgba(107,70,255,0.25)",
          borderRadius: "20px",
          padding: "2rem",
          width: "100%",
          maxWidth: "460px",
          boxShadow: "0 20px 80px rgba(0,0,0,0.6), 0 0 60px rgba(107,70,255,0.15)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "1.5rem",
          }}
        >
          <div>
            <h3
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 700,
                fontSize: "1.15rem",
                color: "var(--text-primary)",
                margin: 0,
              }}
            >
              Create New Meeting
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", margin: "0.25rem 0 0" }}>
              Set up a meeting shell to process and analyze later
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "none",
              borderRadius: "8px",
              width: "32px",
              height: "32px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-muted)",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div
            style={{
              background: "rgba(248,113,113,0.1)",
              border: "1px solid rgba(248,113,113,0.25)",
              borderRadius: "10px",
              padding: "0.65rem 1rem",
              color: "#FCA5A5",
              fontSize: "0.82rem",
              marginBottom: "1rem",
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label
              style={{
                color: "var(--text-secondary)",
                fontSize: "0.8rem",
                fontWeight: 500,
                marginBottom: "0.4rem",
                display: "block",
              }}
            >
              Meeting Title *
            </label>
            <input
              id="upload-modal-title"
              type="text"
              placeholder="e.g. Q3 Strategy Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
              style={{
                width: "100%",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(107,70,255,0.2)",
                borderRadius: "10px",
                padding: "0.75rem 1rem",
                color: "var(--text-primary)",
                fontSize: "0.9rem",
                outline: "none",
              }}
            />
          </div>

          <div>
            <label
              style={{
                color: "var(--text-secondary)",
                fontSize: "0.8rem",
                fontWeight: 500,
                marginBottom: "0.4rem",
                display: "block",
              }}
            >
              Description (optional)
            </label>
            <input
              id="upload-modal-desc"
              type="text"
              placeholder="Key agenda or project details"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{
                width: "100%",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(107,70,255,0.2)",
                borderRadius: "10px",
                padding: "0.75rem 1rem",
                color: "var(--text-primary)",
                fontSize: "0.9rem",
                outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              style={{
                flex: 1,
                padding: "0.75rem",
                borderRadius: "10px",
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "var(--text-secondary)",
                fontWeight: 500,
                cursor: isLoading ? "not-allowed" : "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary"
              style={{
                flex: 2,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
              }}
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
                  Creating…
                </>
              ) : (
                <>
                  <Plus size={16} /> Create Meeting
                </>
              )}
            </button>
          </div>
        </form>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// ── Main Dashboard Page Component ───────────────────────────────────────────
export default function DashboardPage() {
  const router = useRouter();
  const { showToast } = useAuth();
  const { meetings, isLoading, isError, refetch, retryMeeting } = useMeetings();

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // Filter processing meetings
  const processingMeetings = meetings.filter((m) =>
    ["processing", "queued", "transcribing", "diarizing", "embedding", "uploaded", "ocr_processing", "chunking"].includes(
      m.status?.toLowerCase()
    )
  );

  // Handle retry
  const handleRetry = async (meetingId: number) => {
    setRetryingId(meetingId);
    try {
      await retryMeeting(meetingId);
      showToast("✓ Meeting sent for reprocessing", "success");
      await refetch();
    } catch (err: any) {
      showToast(err?.response?.data?.detail || "✕ Unable to retry meeting", "error");
    } finally {
      setRetryingId(null);
    }
  };

  if (isError) {
    return <DashboardError onRetry={() => refetch()} />;
  }

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
      {/* Dashboard Header Greeting */}
      <DashboardHeader />

      {/* Quick Action Buttons */}
      <QuickActions
        onOpenUpload={() => setShowUploadModal(true)}
        onOpenCreate={() => setShowUploadModal(true)}
      />

      {/* Skeleton Loading State (prevents flash of 0 count) */}
      {isLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* Skeleton stat cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "1rem",
            }}
          >
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                style={{
                  height: "100px",
                  background: "rgba(255,255,255,0.03)",
                  borderRadius: "16px",
                  animation: "pulse 1.5s infinite ease-in-out",
                }}
              />
            ))}
          </div>
          {/* Skeleton table */}
          <div
            style={{
              height: "240px",
              background: "rgba(255,255,255,0.03)",
              borderRadius: "18px",
              animation: "pulse 1.5s infinite ease-in-out",
            }}
          />
          <style>{`@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }`}</style>
        </div>
      ) : meetings.length === 0 ? (
        /* Empty State */
        <EmptyMeetings onUploadClick={() => setShowUploadModal(true)} />
      ) : (
        /* Active Dashboard Content */
        <>
          {/* Summary Stat Cards */}
          <DashboardStats meetings={meetings} isLoading={isLoading} />

          {/* Currently Processing Progress Section */}
          <ProcessingProgress processingMeetings={processingMeetings} />

          {/* Recent Meetings List / Table */}
          <RecentMeetings
            meetings={meetings}
            onRetry={handleRetry}
            retryingId={retryingId}
          />
        </>
      )}

      {/* Upload & Create Modal */}
      {showUploadModal && (
        <CreateMeetingModal
          onClose={() => setShowUploadModal(false)}
          onCreated={(meeting) => {
            showToast("✓ Meeting created successfully", "success");
            setShowUploadModal(false);
            refetch();
            router.push(`/meetings/${meeting.id}`);
          }}
        />
      )}
    </div>
  );
}
