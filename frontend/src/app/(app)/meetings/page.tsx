"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { api, getErrorMessage } from "@/lib/api";
import { Meeting } from "@/types";
import {
  Plus,
  Video,
  Upload,
  Trash2,
  Search,
  Loader2,
  Calendar,
  X,
  ChevronRight,
  RefreshCw,
  LayoutGrid,
  List,
  Sparkles,
  FileAudio,
} from "lucide-react";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { MeetingStatusBadge } from "@/components/ui/badge-variants";
import { MeetingCard } from "@/components/ui/meeting-card";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonMeetingCard, SkeletonTableRow } from "@/components/ui/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion, AnimatePresence } from "motion/react";
import { DeleteMeetingModal } from "@/components/meetings/DeleteMeetingModal";

// ── Status Filter Options ──────────────────────────────────────────────────────
const STATUS_FILTERS = [
  { value: "", label: "All Meetings" },
  { value: "created", label: "Created (Blank)" },
  { value: "completed", label: "Completed" },
  { value: "processing", label: "In Progress" },
  { value: "uploaded", label: "Uploaded" },
  { value: "queued", label: "Queued" },
  { value: "failed", label: "Failed" },
];

function formatDate(iso: string) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatFileSize(bytes?: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Upload Modal ───────────────────────────────────────────────────────────────
function UploadModal({
  meeting,
  onClose,
  onUploaded,
}: {
  meeting: Meeting;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [uploadStage, setUploadStage] = useState<"idle" | "uploading" | "server_processing">("idle");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ALLOWED = [
    "audio/mpeg",
    "audio/wav",
    "video/mp4",
    "audio/mp4",
    "audio/x-m4a",
    "application/pdf",
  ];

  const handleFile = (f: File) => {
    if (!ALLOWED.includes(f.type) && !f.name.match(/\.(mp3|wav|mp4|m4a|pdf)$/i)) {
      setError("Unsupported file type. Use MP3, WAV, MP4, M4A, or PDF.");
      return;
    }
    setError("");
    setFile(f);
    setProgress(0);
    setLoadedBytes(0);
    setTotalBytes(f.size);
    setUploadStage("idle");
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError("");
    setProgress(0);
    setLoadedBytes(0);
    setTotalBytes(file.size);
    setUploadStage("uploading");

    const form = new FormData();
    form.append("file", file);
    try {
      await api.post(`/meetings/${meeting.id}/upload`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => {
          if (e.total) {
            const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
            setProgress(pct);
            setLoadedBytes(e.loaded);
            setTotalBytes(e.total);
            if (pct >= 100) {
              setUploadStage("server_processing");
            }
          }
        },
      });
      setUploadStage("server_processing");
      onUploaded();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
      setUploading(false);
      setUploadStage("idle");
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
        if (e.target === e.currentTarget && !uploading) onClose();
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
            <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">Upload Recording</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate max-w-[280px]">
              {meeting.title}
            </p>
          </div>
          {!uploading && (
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-amber-500/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Drop Zone */}
        <div
          onClick={() => !uploading && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (uploading) return;
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-all duration-200 mb-4 ${
            uploading
              ? "opacity-60 cursor-not-allowed border-amber-500/40 bg-amber-500/5"
              : file
              ? "border-amber-500/60 bg-amber-500/10 cursor-pointer"
              : "border-[var(--border-color)] bg-[var(--bg-input)] hover:border-amber-500/40 hover:bg-amber-500/5 cursor-pointer"
          }`}
        >
          <Upload className={`h-8 w-8 mb-2 ${file ? "text-amber-500" : "text-[var(--text-muted)]"}`} />
          {file ? (
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{file.name}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 font-mono">{formatFileSize(file.size)}</p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Click or drag & drop audio/video file
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">MP3, WAV, MP4, M4A, PDF (up to 500MB)</p>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.mp4,.m4a,.pdf,audio/*,video/mp4"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>

        {/* Upload Progress Bar */}
        {uploading && (
          <div className="space-y-2 mb-4 p-3 rounded-xl border border-amber-500/25 bg-amber-500/5 shadow-inner">
            <div className="flex justify-between items-center text-xs font-semibold">
              <span className="text-[var(--text-primary)] flex items-center gap-1.5 truncate max-w-[240px]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500 flex-shrink-0" />
                {uploadStage === "server_processing" || progress >= 100
                  ? "Upload Complete • Initiating AI..."
                  : `Uploading (${(loadedBytes / (1024 * 1024)).toFixed(1)} / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB)...`}
              </span>
              <span className="text-amber-400 font-bold font-mono text-xs">{progress}%</span>
            </div>

            <div className="h-2 w-full rounded-full bg-stone-800/90 overflow-hidden relative">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9b2c2c] via-[#d97706] to-[#f59e0b] transition-all duration-200"
                style={{ width: `${Math.max(progress, 3)}%` }}
              />
              {progress >= 100 && (
                <div className="absolute inset-0 bg-white/20 animate-pulse rounded-full" />
              )}
            </div>

            <div className="flex justify-between items-center text-[10px] text-[var(--text-muted)] font-mono pt-0.5">
              <span>
                {totalBytes > 0 ? `${((loadedBytes / totalBytes) * 100).toFixed(0)}% uploaded` : "Streaming..."}
              </span>
              <span>
                {uploadStage === "server_processing" || progress >= 100
                  ? "Queuing pipeline"
                  : "Streaming file"}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={uploading}
            className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-amber-500/10 hover:text-[var(--text-primary)]"
          >
            Cancel
          </Button>
          <Button
            onClick={handleUpload}
            disabled={!file || uploading}
            className="flex-[2] bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold gap-2 shadow-lg shadow-red-950/30 cursor-pointer active:scale-[0.98]"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
                {uploadStage === "server_processing" || progress >= 100
                  ? "Initiating Pipeline..."
                  : `Uploading (${progress}%)...`}
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" /> Start AI Analysis
              </>
            )}
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Create Meeting Modal ───────────────────────────────────────────────────────
function CreateMeetingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (m: Meeting) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [expectedSpeakers, setExpectedSpeakers] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    setIsLoading(true);
    try {
      const parsedSpeakers = expectedSpeakers ? parseInt(expectedSpeakers, 10) : undefined;
      const { data } = await api.post<Meeting>("/meetings", {
        title: title.trim(),
        description: description.trim() || undefined,
        expected_speakers: parsedSpeakers && !isNaN(parsedSpeakers) && parsedSpeakers > 0 ? parsedSpeakers : undefined,
      });
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err));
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
            <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">Create New Meeting</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">Initialize a meeting session</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-amber-500/10 transition-colors"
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
              type="text"
              placeholder="e.g. Design Sprint Planning"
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
              type="text"
              placeholder="Key agenda, project goals, or participant notes"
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

// ── Main Meetings Content Inner Component ──────────────────────────────────────
function MeetingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [uploadMeeting, setUploadMeeting] = useState<Meeting | null>(null);
  const [statusFilter, setStatusFilter] = useState(searchParams?.get("status") || "");
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [meetingToDelete, setMeetingToDelete] = useState<Meeting | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Read upload param from query
  useEffect(() => {
    if (searchParams?.get("upload") === "true") {
      setShowCreate(true);
    }
  }, [searchParams]);

  const { data: meetings = [], isLoading, refetch, isFetching } = useQuery<Meeting[]>({
    queryKey: ["meetings"],
    queryFn: async () => {
      const { data } = await api.get<Meeting[]>("/meetings", { params: { limit: 100 } });
      return data;
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const hasActive = data.some((m) =>
        ["processing", "queued", "transcribing", "diarizing", "embedding", "uploaded", "ocr_processing", "chunking"].includes(
          m.status?.toLowerCase() || ""
        )
      );
      return hasActive ? 3000 : false;
    },
  });

  const filtered = meetings.filter((m) => {
    const matchStatus =
      !statusFilter ||
      m.status?.toLowerCase() === statusFilter.toLowerCase() ||
      (statusFilter === "completed" &&
        ["completed", "summary_ready", "embedding_complete"].includes(m.status?.toLowerCase()));
    const matchSearch =
      !searchTerm ||
      m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.description || "").toLowerCase().includes(searchTerm.toLowerCase());
    return matchStatus && matchSearch;
  });

  const handleDeleteClick = (meeting: Meeting, e: React.MouseEvent) => {
    e.stopPropagation();
    setMeetingToDelete(meeting);
  };

  const confirmDeleteMeeting = async () => {
    if (!meetingToDelete) return;
    const id = meetingToDelete.id;
    setIsDeleting(true);
    try {
      await api.delete(`/meetings/${id}`);
      // Optimistic cache update ensures instant removal across UI without freezing
      queryClient.setQueryData<Meeting[]>(["meetings"], (old) =>
        old ? old.filter((m) => m.id !== id) : []
      );
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setMeetingToDelete(null);
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreated = (meeting: Meeting) => {
    queryClient.invalidateQueries({ queryKey: ["meetings"] });
    setShowCreate(false);
    router.push(`/meetings/${meeting.id}`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Breadcrumb Navigation */}
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Meetings", href: "/meetings", isActive: true },
        ]}
      />

      {/* Top Bar / Header */}
      <BlurFade delay={0.02} inView={false}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)] tracking-tight flex items-center gap-3">
              Meetings
              <span className="inline-flex items-center justify-center rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                {meetings.length}
              </span>
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Browse, search, and manage executive recordings and AI intelligence
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="gap-1.5 border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-amber-500/10"
              title="Refresh meetings list"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin text-amber-500" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>

            <Button
              onClick={() => setShowCreate(true)}
              className="gap-2 bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold shadow-lg shadow-red-950/30 cursor-pointer active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>New Meeting</span>
            </Button>
          </div>
        </div>
      </BlurFade>

      {/* Filters, Search & View Modes */}
      <BlurFade delay={0.06} inView={false}>
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-md shadow-sm">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)] pointer-events-none" />
            <Input
              type="text"
              placeholder="Search meetings by title or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 focus:ring-amber-500/20 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm h-9"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1">
            {STATUS_FILTERS.map((f) => {
              const isSelected = statusFilter === f.value;
              return (
                <button
                  key={f.value}
                  onClick={() => setStatusFilter(f.value)}
                  className={`relative rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? "text-white"
                      : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-amber-500/10 border border-[var(--border-color)]"
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="meeting-status-filter-pill"
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-[#9b2c2c] to-[#b45309] shadow-sm"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              );
            })}
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] p-0.5 self-end md:self-auto relative">
            <button
              onClick={() => setViewMode("grid")}
              className={`relative rounded-md p-1.5 transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
              title="Grid view"
            >
              {viewMode === "grid" && (
                <motion.div
                  layoutId="meetings-viewmode-pill"
                  className="absolute inset-0 rounded-md bg-gradient-to-r from-[#9b2c2c] to-[#b45309] shadow-sm"
                  transition={{ type: "spring", stiffness: 450, damping: 32 }}
                />
              )}
              <LayoutGrid className="h-4 w-4 relative z-10" />
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`relative rounded-md p-1.5 transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
              title="List view"
            >
              {viewMode === "list" && (
                <motion.div
                  layoutId="meetings-viewmode-pill"
                  className="absolute inset-0 rounded-md bg-gradient-to-r from-[#9b2c2c] to-[#b45309] shadow-sm"
                  transition={{ type: "spring", stiffness: 450, damping: 32 }}
                />
              )}
              <List className="h-4 w-4 relative z-10" />
            </button>
          </div>
        </div>
      </BlurFade>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonMeetingCard key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-8">
          <EmptyState
            variant={searchTerm || statusFilter ? "search" : "default"}
            icon={<Video className="h-8 w-8 text-amber-500" />}
            title={
              searchTerm || statusFilter
                ? "No meetings match your criteria"
                : "No meetings recorded yet"
            }
            description={
              searchTerm || statusFilter
                ? "Try adjusting your search terms or clearing status filters to find what you're looking for."
                : "Create your first meeting shell or upload an audio/video recording to generate transcripts and AI intelligence."
            }
            action={
              searchTerm || statusFilter
                ? {
                    label: "Clear Filters",
                    onClick: () => {
                      setSearchTerm("");
                      setStatusFilter("");
                    },
                    variant: "outline",
                  }
                : {
                    label: "Create First Meeting",
                    onClick: () => setShowCreate(true),
                    icon: <Plus className="h-4 w-4" />,
                    variant: "default",
                  }
            }
          />
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {viewMode === "grid" ? (
            /* Grid Presentation */
            <motion.div
              key="meetings-grid-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {filtered.map((meeting, index) => (
                <BlurFade key={meeting.id} delay={0.03 * Math.min(index, 8)} inView={false}>
                  <MeetingCard
                    id={meeting.id}
                    title={meeting.title}
                    date={meeting.created_at}
                    status={meeting.status}
                    progress={meeting.progress}
                    summaryPreview={meeting.description || undefined}
                    onClick={() => router.push(`/meetings/${meeting.id}`)}
                  >
                    <div className="mt-3 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
                      {!meeting.file_size ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/15"
                          onClick={(e) => {
                            e.stopPropagation();
                            setUploadMeeting(meeting);
                          }}
                        >
                          <Upload className="h-3 w-3" />
                          Upload File
                        </Button>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)] font-mono">
                          {formatFileSize(meeting.file_size)}
                        </span>
                      )}

                      <button
                        onClick={(e) => handleDeleteClick(meeting, e)}
                        className="rounded-md p-1 text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete meeting"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </MeetingCard>
                </BlurFade>
              ))}
            </motion.div>
          ) : (
            /* List / Table Presentation */
            <motion.div
              key="meetings-list-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-md shadow-sm"
            >
              <div className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((meeting) => (
                  <motion.div
                    key={meeting.id}
                    whileHover={{ x: 2 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => router.push(`/meetings/${meeting.id}`)}
                    className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-colors hover:bg-amber-500/5 cursor-pointer"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5 sm:mt-0">
                        <FileAudio className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-sm text-[var(--text-primary)] group-hover:text-[#9b2c2c] dark:group-hover:text-amber-400 transition-colors truncate">
                            {meeting.title}
                          </h4>
                          <MeetingStatusBadge status={meeting.status} size="sm" />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] mt-1">
                          {meeting.description && (
                            <span className="truncate max-w-xs text-[var(--text-secondary)]">
                              {meeting.description}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-mono">
                            <Calendar className="h-3 w-3" />
                            {formatDate(meeting.created_at)}
                          </span>
                          {meeting.file_size && (
                            <span className="text-[var(--text-muted)] font-mono">{formatFileSize(meeting.file_size)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2.5 self-end sm:self-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!meeting.file_size && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/15"
                          onClick={() => setUploadMeeting(meeting)}
                        >
                          <Upload className="h-3 w-3" />
                          Upload
                        </Button>
                      )}

                      <button
                        onClick={(e) => handleDeleteClick(meeting, e)}
                        className="rounded-md p-1 text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete meeting"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>

                      <ChevronRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Modals */}
      <AnimatePresence>
        {showCreate && (
          <CreateMeetingModal
            onClose={() => setShowCreate(false)}
            onCreated={handleCreated}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {uploadMeeting && (
          <UploadModal
            meeting={uploadMeeting}
            onClose={() => setUploadMeeting(null)}
            onUploaded={() => {
              queryClient.invalidateQueries({ queryKey: ["meetings"] });
              refetch();
            }}
          />
        )}
      </AnimatePresence>

      <DeleteMeetingModal
        isOpen={!!meetingToDelete}
        meetingTitle={meetingToDelete?.title}
        meetingId={meetingToDelete?.id}
        onClose={() => {
          if (!isDeleting) setMeetingToDelete(null);
        }}
        onConfirm={confirmDeleteMeeting}
        isDeleting={isDeleting}
      />
    </div>
  );
}

export default function MeetingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading meetings...</div>}>
      <MeetingsContent />
    </Suspense>
  );
}
