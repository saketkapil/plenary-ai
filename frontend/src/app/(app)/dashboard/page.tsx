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
import { SkeletonStatCard, SkeletonMeetingCard } from "@/components/ui/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Loader2, Plus } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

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
  const [expectedSpeakers, setExpectedSpeakers] = useState("");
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
      const parsedSpeakers = expectedSpeakers ? parseInt(expectedSpeakers, 10) : undefined;
      const newMeeting = await meetingService.createMeeting({
        title: title.trim(),
        description: description.trim() || undefined,
        expected_speakers: parsedSpeakers && !isNaN(parsedSpeakers) && parsedSpeakers > 0 ? parsedSpeakers : undefined,
      });

      onCreated(newMeeting);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || "Failed to create meeting");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-stone-950/40"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">
              Create New Meeting
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Set up an executive session shell to process and analyze
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-amber-500/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Meeting Title <span className="text-amber-500">*</span>
            </label>
            <Input
              id="upload-modal-title"
              type="text"
              placeholder="e.g. Executive Board Strategy Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 focus:ring-amber-500/20 text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Description (optional)
            </label>
            <Input
              id="upload-modal-desc"
              type="text"
              placeholder="Key agenda or strategic objectives"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 focus:ring-amber-500/20 text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Expected speakers (optional)
            </label>
            <Input
              id="upload-modal-expected-speakers"
              type="number"
              min="1"
              max="50"
              placeholder="Auto-detect"
              value={expectedSpeakers}
              onChange={(e) => setExpectedSpeakers(e.target.value)}
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 focus:ring-amber-500/20 text-[var(--text-primary)]"
            />
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Leave blank to automatically detect the number of speakers.
            </p>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
              className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-amber-500/10 hover:text-[var(--text-primary)]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className="flex-[2] bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold gap-2 shadow-lg shadow-red-950/30 cursor-pointer active:scale-[0.98]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Create Meeting
                </>
              )}
            </Button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Main Dashboard Page Component ───────────────────────────────────────────
export default function DashboardPage() {
  const router = useRouter();
  const { showToast } = useAuth();
  const { meetings, isLoading, isError, refetch, retryMeeting } = useMeetings();

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // Filter processing meetings (exclude created/blank meetings)
  const processingMeetings = meetings.filter((m) =>
    ["processing", "queued", "transcribing", "diarizing", "embedding", "uploaded", "ocr_processing", "chunking"].includes(
      m.status?.toLowerCase()
    ) && m.status?.toLowerCase() !== "created" && Boolean(m.file_key || m.status?.toLowerCase() !== "uploaded")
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
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Dashboard Header Greeting */}
      <DashboardHeader />

      {/* Quick Action Buttons */}
      <QuickActions
        onOpenUpload={() => router.push("/meetings?upload=true")}
        onOpenCreate={() => setShowUploadModal(true)}
      />

      {/* Skeleton Loading State */}
      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonStatCard key={i} />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <SkeletonMeetingCard key={i} />
            ))}
          </div>
        </div>
      ) : meetings.length === 0 ? (
        /* Empty State */
        <EmptyMeetings onUploadClick={() => router.push("/meetings?upload=true")} />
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
      <AnimatePresence>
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
      </AnimatePresence>
    </div>
  );
}
