"use client";

import { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getErrorMessage } from "@/lib/api";
import {
  meetingWorkspaceService,
  ActionItem,
  KeyDecision,
  TranscriptSegment,
  SummaryItem,
  ProcessingLogItem,
  MeetingQuestionItem,
} from "@/services/meetingWorkspaceService";
import { MeetingDetail } from "@/types";
import {
  Upload,
  RefreshCw,
  Sparkles,
  FileText,
  Loader2,
  Clock,
  Calendar,
  AlertCircle,
  X,
  Search,
  MessageSquare,
  ListTodo,
  Scale,
  Users,
  ShieldAlert,
  Send,
  User,
  ChevronRight,
  Image as ImageIcon,
  FileAudio,
} from "lucide-react";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { MeetingStatusBadge } from "@/components/ui/badge-variants";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion, AnimatePresence } from "motion/react";

function formatTime(seconds?: number | null) {
  if (seconds === undefined || seconds === null) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function getSpeakerBadgeStyle(speaker?: string | null) {
  const name = speaker?.trim() || "Speaker 1";
  if (name.includes("1"))
    return { bg: "bg-purple-500/15", color: "text-purple-400", border: "border-purple-500/30" };
  if (name.includes("2"))
    return { bg: "bg-emerald-500/15", color: "text-emerald-400", border: "border-emerald-500/30" };
  if (name.includes("3"))
    return { bg: "bg-blue-500/15", color: "text-blue-400", border: "border-blue-500/30" };
  if (name.includes("4"))
    return { bg: "bg-amber-500/15", color: "text-amber-400", border: "border-amber-500/30" };
  return { bg: "bg-rose-500/15", color: "text-rose-400", border: "border-rose-500/30" };
}

type WorkspaceTab =
  | "overview"
  | "transcript"
  | "summary"
  | "actions"
  | "decisions"
  | "timeline"
  | "speakers"
  | "risks"
  | "ocr"
  | "chat";

// ── Logs Console Component ──────────────────────────────────────────────────
function ProcessingLogs({ meetingId }: { meetingId: number }) {
  const { data: logs = [] } = useQuery<ProcessingLogItem[]>({
    queryKey: ["meeting-logs", meetingId],
    queryFn: () => meetingWorkspaceService.getProcessingLogs(meetingId),
    refetchInterval: 3000,
  });

  return (
    <div className="mt-6 text-left">
      <p className="text-xs font-semibold text-[var(--text-primary)] mb-2 flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
        Processing Activity Stream
      </p>
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-3.5 max-h-48 overflow-y-auto font-mono text-[11px] space-y-1.5 shadow-inner">
        {logs.length > 0 ? (
          logs.map((log) => {
            const timeStr = new Date(log.created_at).toLocaleTimeString();
            const isError = log.log_level === "ERROR";
            const isWarning = log.log_level === "WARNING";
            const color = isError
              ? "text-rose-400"
              : isWarning
              ? "text-amber-400"
              : "text-emerald-400";

            return (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.18 }}
                className="flex gap-2 items-start leading-relaxed"
              >
                <span className="text-[var(--text-muted)] flex-shrink-0">[{timeStr}]</span>
                <span className={`${color} font-bold flex-shrink-0`}>[{log.stage}]</span>
                <span className="text-[var(--text-secondary)] break-words">{log.message}</span>
              </motion.div>
            );
          })
        ) : (
          <div className="text-[var(--text-muted)] text-center py-2">
            Connecting to AI pipeline event logger...
          </div>
        )}
      </div>
    </div>
  );
}

// ── Meeting Upload Screen Component ───────────────────────────────────────────
function MeetingUploadScreen({
  meeting,
  onUploaded,
}: {
  meeting: MeetingDetail;
  onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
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
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      await api.post(`/meetings/${meeting.id}/upload`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => {
          if (e.total) setProgress(Math.round((e.loaded / e.total) * 100));
        },
      });
      onUploaded();
    } catch (err) {
      setError(getErrorMessage(err));
      setUploading(false);
    }
  };

  return (
    <BlurFade delay={0.05} inView={false}>
      <div className="max-w-lg mx-auto mt-12 p-6 sm:p-8 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-xl shadow-2xl">
        <div className="text-center mb-6">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-500/30 bg-purple-500/10 text-purple-400 mb-3 shadow-[0_0_20px_rgba(107,70,255,0.2)]">
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Upload Meeting Recording</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Provide audio or video for <strong className="text-purple-400">{meeting.title}</strong>
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-all mb-5 ${
            file
              ? "border-purple-500/60 bg-purple-500/10"
              : "border-[var(--border-color)] bg-[var(--bg-input)] hover:border-purple-500/40 hover:bg-purple-500/5"
          }`}
        >
          <Upload className={`h-8 w-8 mb-2 ${file ? "text-purple-400" : "text-[var(--text-muted)]"}`} />
          {file ? (
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{file.name}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {(file.size / (1024 * 1024)).toFixed(1)} MB
              </p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Drop recording here or browse</p>
              <p className="text-xs text-[var(--text-muted)] mt-1">Supports MP3, WAV, MP4, M4A, PDF (max 500 MB)</p>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.mp4,.m4a,.pdf,audio/*,video/mp4"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>

        {uploading && (
          <div className="space-y-1.5 mb-5">
            <div className="flex justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Uploading to cloud storage...</span>
              <span className="text-purple-400 font-bold">{progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <Button
          onClick={handleUpload}
          disabled={!file || uploading}
          className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold py-2.5 gap-2 shadow-lg shadow-purple-600/20"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Uploading & Initiating Pipeline...
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" /> Start AI Analysis
            </>
          )}
        </Button>
      </div>
    </BlurFade>
  );
}

// ── Meeting Processing Screen Component ──────────────────────────────────────
function MeetingProcessingScreen({
  meeting,
  onRetry,
  retrying,
}: {
  meeting: MeetingDetail;
  onRetry: () => void;
  retrying: boolean;
}) {
  const isFailed = meeting.status === "failed";
  const progressPercent = Math.max(meeting.progress || 0, 8);

  const steps = [
    { label: "Audio Uploaded", done: true },
    { label: "Whisper Transcription", done: progressPercent >= 30 },
    { label: "Speaker Diarization", done: progressPercent >= 60 },
    { label: "Multi-Agent AI Intelligence", done: progressPercent >= 90 },
  ];

  return (
    <BlurFade delay={0.05} inView={false}>
      <div className="max-w-xl mx-auto mt-12 p-6 sm:p-8 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-xl shadow-2xl text-center">
        <div className="flex justify-center mb-4">
          {isFailed ? (
            <div className="h-14 w-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <AlertCircle className="h-8 w-8" />
            </div>
          ) : (
            <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          )}
        </div>

        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {isFailed ? "Processing Encountered An Issue" : "Analyzing Meeting Intelligence"}
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-md mx-auto">
          {isFailed
            ? "An error occurred during AI analysis. You can trigger a reprocessing retry."
            : `Pipeline is running (${meeting.status.replace(/_/g, " ")}). Progress updates stream live.`}
        </p>

        {/* Progress bar */}
        <div className="my-6 space-y-2 text-left">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-[var(--text-secondary)]">Pipeline Execution</span>
            <span className={isFailed ? "text-rose-400" : "text-amber-400"}>
              {isFailed ? "Failed" : `${meeting.progress || 0}%`}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800/80 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isFailed
                  ? "bg-rose-500"
                  : "bg-gradient-to-r from-amber-500 via-purple-500 to-indigo-500"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Step pipeline list */}
        <div className="grid grid-cols-2 gap-2 text-left mb-6">
          {steps.map((step, idx) => (
            <div
              key={idx}
              className={`flex items-center gap-2 p-2 rounded-lg border text-xs ${
                step.done
                  ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-400 font-semibold"
                  : "border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-muted)]"
              }`}
            >
              <div
                className={`h-4 w-4 rounded-full flex items-center justify-center text-[10px] ${
                  step.done ? "bg-emerald-500/20 text-emerald-400 font-bold" : "bg-[var(--border-color)] text-[var(--text-muted)]"
                }`}
              >
                {step.done ? "✓" : idx + 1}
              </div>
              <span className="truncate">{step.label}</span>
            </div>
          ))}
        </div>

        {isFailed && meeting.error_message && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 text-left">
            <strong>Error details:</strong> {meeting.error_message}
          </div>
        )}

        {isFailed && (
          <Button
            onClick={onRetry}
            disabled={retrying}
            variant="destructive"
            className="gap-2 px-6"
          >
            {retrying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Retrying Analysis...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" /> Retry Pipeline
              </>
            )}
          </Button>
        )}

        {/* Activity Logs Console */}
        <ProcessingLogs meetingId={meeting.id} />
      </div>
    </BlurFade>
  );
}

// ── Meeting Workspace Page ─────────────────────────────────────────────────────
export default function MeetingWorkspacePage() {
  const params = useParams();
  const meetingId = parseInt(params.id as string, 10);
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [reprocessing, setReprocessing] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: "user" | "ai"; text: string; sources?: any[] }>
  >([
    {
      sender: "ai",
      text: "Hello! I am your AI meeting intelligence assistant. Ask me anything about this meeting's decisions, action items, speaker contributions, or transcript details.",
    },
  ]);
  const [inputQuestion, setInputQuestion] = useState("");
  const [isChatSending, setIsChatSending] = useState(false);
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>("all");
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Intelligence state
  const [intelligenceData, setIntelligenceData] = useState<any>(null);
  const [intelligenceLoading, setIntelligenceLoading] = useState(false);

  // Query meeting detail
  const { data: meeting, isLoading, error } = useQuery<MeetingDetail>({
    queryKey: ["meeting", meetingId],
    queryFn: () => meetingWorkspaceService.getMeetingDetail(meetingId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status) return false;
      const isDone = ["completed", "summary_ready", "embedding_complete", "failed"].includes(status);
      return isDone ? false : 3000;
    },
  });

  const isComplete = meeting
    ? ["completed", "summary_ready", "embedding_complete"].includes(meeting.status)
    : false;

  // Query transcript segments
  const { data: transcriptSegments = [] } = useQuery<TranscriptSegment[]>({
    queryKey: ["meeting-transcript", meetingId],
    queryFn: () => meetingWorkspaceService.getTranscript(meetingId),
    enabled: !!meeting && isComplete,
  });

  // Query summaries
  const { data: summaries = [] } = useQuery<SummaryItem[]>({
    queryKey: ["meeting-summary", meetingId],
    queryFn: () => meetingWorkspaceService.getSummary(meetingId),
    enabled: !!meeting && isComplete,
  });

  // Query action items
  const { data: actionItems = [] } = useQuery<ActionItem[]>({
    queryKey: ["meeting-actions", meetingId],
    queryFn: () => meetingWorkspaceService.getActionItems(meetingId),
    enabled: !!meeting && isComplete,
  });

  // Query key decisions
  const { data: keyDecisions = [] } = useQuery<KeyDecision[]>({
    queryKey: ["meeting-decisions", meetingId],
    queryFn: () => meetingWorkspaceService.getDecisions(meetingId),
    enabled: !!meeting && isComplete,
  });

  // Query OCR results
  const { data: ocrResults = [] } = useQuery<any[]>({
    queryKey: ["meeting-ocr", meetingId],
    queryFn: () => meetingWorkspaceService.getOCR(meetingId),
    enabled: !!meeting && isComplete,
  });

  // Query Meeting Questions
  const { data: meetingQuestions = [] } = useQuery<MeetingQuestionItem[]>({
    queryKey: ["meeting-questions", meetingId],
    queryFn: () => meetingWorkspaceService.getQuestions(meetingId),
    enabled: !!meeting && isComplete,
  });

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  const handleReprocess = async () => {
    if (!meeting?.file_key) return;
    setReprocessing(true);
    try {
      await api.post(`/meetings/${meetingId}/reprocess`);
      queryClient.invalidateQueries({ queryKey: ["meeting", meetingId] });
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setReprocessing(false);
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await api.post(`/meetings/${meetingId}/retry`);
      queryClient.invalidateQueries({ queryKey: ["meeting", meetingId] });
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setRetrying(false);
    }
  };

  const handleRunIntelligence = async () => {
    setIntelligenceLoading(true);
    try {
      const res = await meetingWorkspaceService.getIntelligence(meetingId);
      setIntelligenceData(res);
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setIntelligenceLoading(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputQuestion.trim() || isChatSending) return;

    const q = inputQuestion.trim();
    setInputQuestion("");
    setChatMessages((prev) => [...prev, { sender: "user", text: q }]);
    setIsChatSending(true);

    try {
      const res = await meetingWorkspaceService.sendChatMessage(meetingId, q);
      setChatMessages((prev) => [
        ...prev,
        { sender: "ai", text: res.answer, sources: res.sources },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: `Sorry, I encountered an issue answering: ${getErrorMessage(err)}`,
        },
      ]);
    } finally {
      setIsChatSending(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-24 space-y-4">
        <Loader2 className="h-8 w-8 text-purple-400 animate-spin" />
        <p className="text-xs text-[var(--text-muted)]">Loading meeting intelligence workspace...</p>
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <div className="py-12">
        <EmptyState
          variant="error"
          title="Meeting Not Found"
          description="The meeting you are trying to access does not exist or you do not have permission to view it."
          action={{
            label: "Back to Meetings",
            onClick: () => router.push("/meetings"),
            variant: "default",
          }}
        />
      </div>
    );
  }

  // ── Enforce Upload Flow ──
  if (!meeting.file_key) {
    return (
      <div className="max-w-7xl mx-auto space-y-3">
        <MeetingUploadScreen
          meeting={meeting}
          onUploaded={() => queryClient.invalidateQueries({ queryKey: ["meeting", meetingId] })}
        />
      </div>
    );
  }

  // ── Enforce Processing Flow ──
  if (!isComplete) {
    return (
      <div className="max-w-7xl mx-auto space-y-3">
        <MeetingProcessingScreen
          meeting={meeting}
          onRetry={handleRetry}
          retrying={retrying}
        />
      </div>
    );
  }

  // ── Full Completed Meeting Workspace ──
  const tabConfigs = [
    { id: "overview", label: "Overview", icon: Sparkles },
    { id: "transcript", label: "Transcript", icon: FileText, count: transcriptSegments.length },
    { id: "summary", label: "Summary", icon: Sparkles },
    { id: "actions", label: "Actions", icon: ListTodo, count: actionItems.length },
    { id: "decisions", label: "Decisions", icon: Scale, count: keyDecisions.length },
    { id: "timeline", label: "Timeline", icon: Clock },
    { id: "speakers", label: "Speakers", icon: Users },
    { id: "risks", label: "Risks", icon: ShieldAlert },
    { id: "ocr", label: "OCR Slides", icon: ImageIcon, count: ocrResults.length },
    { id: "chat", label: "AI Chat", icon: MessageSquare },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-3 sm:space-y-3.5">
      {/* Header Bar */}
      <BlurFade delay={0.02} inView={false}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-md shadow-sm">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
                {meeting.title}
              </h1>
              <MeetingStatusBadge status={meeting.status} size="default" />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {new Date(meeting.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              {meeting.duration && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  {formatTime(meeting.duration)}
                </span>
              )}
              {meeting.language && (
                <span className="uppercase text-[11px] font-semibold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded">
                  {meeting.language}
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReprocess}
              disabled={reprocessing}
              className="gap-1.5 border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? "animate-spin text-purple-400" : ""}`} />
              <span>{reprocessing ? "Reprocessing..." : "Reprocess"}</span>
            </Button>

            <Button
              size="sm"
              onClick={handleRunIntelligence}
              disabled={intelligenceLoading}
              className="gap-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold shadow-lg shadow-purple-600/20"
            >
              {intelligenceLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Synthesizing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Run Full Intelligence</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </BlurFade>

      {/* Tabs Navigation Bar */}
      <BlurFade delay={0.05} inView={false}>
        <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[var(--border-color)] scrollbar-none relative">
          {tabConfigs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as WorkspaceTab)}
                className={`relative flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? "text-purple-300"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-purple-500/5"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="meeting-workspace-tab-indicator"
                    className="absolute inset-0 rounded-lg bg-purple-600/15 border border-purple-500/30 shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon className={`h-3.5 w-3.5 ${isActive ? "text-purple-400" : "text-[var(--text-muted)]"}`} />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        isActive
                          ? "bg-purple-500/30 text-purple-300"
                          : "bg-[var(--bg-input)] text-[var(--text-muted)]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </BlurFade>

      {/* Tab Contents */}
      <div className="pt-1">
        {/* ── TAB: OVERVIEW ── */}
        {activeTab === "overview" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-3 sm:space-y-3.5">
              {/* Executive Brief Hero Card */}
              <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-gradient-to-br from-purple-950/20 via-[var(--bg-card)] to-[var(--bg-card)] p-3.5 sm:p-4 backdrop-blur-md shadow-sm">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-purple-500/20 text-purple-400">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                  <h3 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">Executive Brief</h3>
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                  {intelligenceData?.summary?.executive_brief ||
                    intelligenceData?.summary?.executive_summary ||
                    summaries[0]?.content ||
                    meeting.description ||
                    "Executive synthesis is ready. Explore key takeaways, action items, and diarized transcripts below."}
                </p>
              </div>

              {/* KPI Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <StatCard
                  title="Action Items"
                  value={actionItems.length || intelligenceData?.action_items?.total || 0}
                  icon={<ListTodo className="h-4 w-4 text-emerald-400" />}
                  description="Tasks & commitments identified"
                  variant="glow"
                  className="cursor-pointer"
                  onClick={() => setActiveTab("actions")}
                />
                <StatCard
                  title="Key Decisions"
                  value={keyDecisions.length || intelligenceData?.decisions?.total || 0}
                  icon={<Scale className="h-4 w-4 text-purple-400" />}
                  description="Consensus & milestone resolutions"
                  variant="default"
                  className="cursor-pointer"
                  onClick={() => setActiveTab("decisions")}
                />
                <StatCard
                  title="Risks Detected"
                  value={intelligenceData?.risks?.total || 0}
                  icon={<ShieldAlert className="h-4 w-4 text-rose-400" />}
                  description="Potential blockers & friction points"
                  variant="default"
                  className="cursor-pointer"
                  onClick={() => setActiveTab("risks")}
                />
                <StatCard
                  title="Speakers"
                  value={
                    Array.from(new Set(transcriptSegments.map((s) => s.speaker))).length ||
                    (meeting.speaker_transcript ? 2 : 1)
                  }
                  icon={<Users className="h-4 w-4 text-blue-400" />}
                  description="Diarized participants analyzed"
                  variant="default"
                  className="cursor-pointer"
                  onClick={() => setActiveTab("speakers")}
                />
              </div>

              {/* Quick Jump Navigation */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3">
                {[
                  {
                    title: "Speaker Transcript",
                    desc: "Review verbatim timestamped dialogue",
                    tab: "transcript",
                    icon: FileText,
                    color: "text-blue-400",
                  },
                  {
                    title: "Structured Summary",
                    desc: "Key topics, discussion points & highlights",
                    tab: "summary",
                    icon: Sparkles,
                    color: "text-purple-400",
                  },
                  {
                    title: "Ask AI Assistant",
                    desc: "Interactive Q&A over this recording",
                    tab: "chat",
                    icon: MessageSquare,
                    color: "text-emerald-400",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    onClick={() => setActiveTab(item.tab as WorkspaceTab)}
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-purple-500/30 hover:bg-purple-500/5 transition-all cursor-pointer group shadow-sm"
                  >
                    <div className="h-8 w-8 rounded-lg bg-purple-500/10 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <item.icon className={`h-4 w-4 ${item.color}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-semibold text-xs sm:text-sm text-[var(--text-primary)] group-hover:text-purple-400 transition-colors">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">{item.desc}</p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all" />
                  </div>
                ))}
              </div>
            </div>
          </BlurFade>
        )}

        {/* ── TAB: TRANSCRIPT ── */}
        {activeTab === "transcript" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {/* Search & Speaker Filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-sm">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                  <Input
                    type="text"
                    placeholder="Search transcript text or speaker..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 bg-[var(--bg-input)] border-[var(--border-color)] text-xs h-8 text-[var(--text-primary)]"
                  />
                </div>

                {/* Speaker filter pills */}
                {(() => {
                  const uniqueSpeakers = Array.from(
                    new Set(transcriptSegments.map((s) => s.speaker || "Speaker 1"))
                  );
                  return uniqueSpeakers.length > 0 ? (
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      <button
                        onClick={() => setSelectedSpeaker("all")}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
                          selectedSpeaker === "all"
                            ? "bg-purple-600 text-white"
                            : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        All ({transcriptSegments.length})
                      </button>
                      {uniqueSpeakers.map((spk) => {
                        const isSel = selectedSpeaker === spk;
                        return (
                          <button
                            key={spk}
                            onClick={() => setSelectedSpeaker(spk)}
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
                              isSel
                                ? "bg-purple-600 text-white"
                                : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {spk}
                          </button>
                        );
                      })}
                    </div>
                  ) : null;
                })()}
              </div>

              {/* Transcript list */}
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 max-h-[600px] overflow-y-auto space-y-4 shadow-sm">
                {transcriptSegments.length > 0 ? (
                  transcriptSegments
                    .filter((s) => selectedSpeaker === "all" || s.speaker === selectedSpeaker)
                    .filter(
                      (s) =>
                        !searchQuery ||
                        s.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        s.speaker.toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((seg, idx) => {
                      const style = getSpeakerBadgeStyle(seg.speaker);
                      return (
                        <div
                          key={seg.id || idx}
                          className="flex gap-4 pb-3 border-b border-[var(--border-subtle)] last:border-0 last:pb-0"
                        >
                          <div className="w-16 flex-shrink-0 pt-0.5">
                            <span className="font-mono text-[11px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded">
                              {formatTime(seg.start_time || idx * 120)}
                            </span>
                          </div>
                          <div className="flex-1 space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold border ${style.bg} ${style.color} ${style.border}`}
                            >
                              <User className="h-3 w-3" />
                              {seg.speaker}
                            </span>
                            <p className="text-sm text-[var(--text-primary)] leading-relaxed">{seg.text}</p>
                          </div>
                        </div>
                      );
                    })
                ) : meeting.transcript ? (
                  meeting.transcript.split("\n\n").map((para, i) => (
                    <div key={i} className="flex gap-4 pb-3 border-b border-[var(--border-subtle)]">
                      <div className="w-16 flex-shrink-0 pt-0.5">
                        <span className="font-mono text-[11px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded">
                          {formatTime(i * 120)}
                        </span>
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-[var(--text-primary)] leading-relaxed">{para}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    variant="compact"
                    title="No transcript segments found"
                    description="Run the AI transcription pipeline to extract speaker dialogue."
                  />
                )}
              </div>
            </div>
          </BlurFade>
        )}

        {/* ── TAB: SUMMARY ── */}
        {activeTab === "summary" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-6">
              {/* Main summary card */}
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-4 shadow-sm">
                <h3 className="font-bold text-[var(--text-primary)] text-base">Comprehensive Meeting Summary</h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {summaries[0]?.content ||
                    intelligenceData?.summary?.detailed_summary ||
                    intelligenceData?.summary?.executive_summary ||
                    "No detailed summary generated yet. Click 'Run Full Intelligence'."}
                </p>
              </div>

              {/* Key Highlights list */}
              {summaries[0]?.key_points && Array.isArray(summaries[0]?.key_points) && (
                <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-3 shadow-sm">
                  <h4 className="font-semibold text-purple-400 text-sm flex items-center gap-2">
                    <Sparkles className="h-4 w-4" /> Key Discussion Points
                  </h4>
                  <ul className="space-y-2">
                    {summaries[0].key_points.map((point: string, i: number) => (
                      <li key={i} className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-purple-400 mt-1.5 flex-shrink-0" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: ACTIONS ── */}
        {activeTab === "actions" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {actionItems.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {actionItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-2 hover:border-emerald-500/30 transition-all shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="font-semibold text-sm text-[var(--text-primary)]">
                          {item.task || item.description}
                        </h4>
                        {item.status && (
                          <span className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-secondary)]">
                            {item.status}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                        {item.assignee && (
                          <span className="inline-flex items-center gap-1 text-[var(--text-primary)] font-medium">
                            <User className="h-3 w-3 text-purple-400" />
                            {item.assignee}
                          </span>
                        )}
                        {item.due_date && (
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                            <Calendar className="h-3 w-3" />
                            {item.due_date}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={<ListTodo className="h-7 w-7 text-emerald-400" />}
                  title="No action items recorded"
                  description="Run the AI intelligence orchestrator to automatically detect tasks and assignees."
                />
              )}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: DECISIONS ── */}
        {activeTab === "decisions" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {keyDecisions.length > 0 ? (
                <div className="space-y-3">
                  {keyDecisions.map((dec, idx) => (
                    <div
                      key={dec.id || idx}
                      className="rounded-xl border border-purple-500/20 bg-[var(--bg-card)] p-5 space-y-2 hover:border-purple-500/40 transition-all shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Scale className="h-4 w-4 text-purple-400 flex-shrink-0" />
                          <h4 className="font-bold text-sm text-[var(--text-primary)]">
                            {dec.decision || dec.description}
                          </h4>
                        </div>
                        {dec.speaker && (
                          <span className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase border border-purple-500/30 bg-purple-500/10 text-purple-400">
                            {dec.speaker}
                          </span>
                        )}
                      </div>

                      {dec.description && dec.decision && (
                        <p className="text-xs text-[var(--text-secondary)] pl-6">{dec.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={<Scale className="h-7 w-7 text-purple-400" />}
                  title="No key decisions found"
                  description="AI decision extraction will summarize consensus resolutions made during the meeting."
                />
              )}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: TIMELINE ── */}
        {activeTab === "timeline" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 shadow-sm">
              <h3 className="font-bold text-[var(--text-primary)] text-sm mb-4 flex items-center gap-2">
                <Clock className="h-4 w-4 text-purple-400" />
                Chronological Meeting Timeline
              </h3>

              <div className="relative pl-6 space-y-6 border-l-2 border-purple-500/20">
                {(intelligenceData?.timeline?.events || [
                  { timestamp: 0, description: "Meeting started & introductions", event_type: "topic_transition" },
                  { timestamp: 180, description: "Discussion of quarterly roadmap", event_type: "topic_transition" },
                  { timestamp: 420, description: "Decision to approve infrastructure upgrade", event_type: "decision" },
                ]).map((event: any, idx: number) => (
                  <div key={idx} className="relative">
                    <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-[var(--bg-app)] bg-purple-400" />
                    <span className="font-mono text-[10px] text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded">
                      {formatTime(event.timestamp)}
                    </span>
                    <p className="text-xs font-semibold text-[var(--text-primary)] mt-1">{event.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </BlurFade>
        )}

        {/* ── TAB: SPEAKERS ── */}
        {activeTab === "speakers" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from(new Set(transcriptSegments.map((s) => s.speaker || "Speaker 1"))).map(
                  (spk, idx) => {
                    const count = transcriptSegments.filter((s) => s.speaker === spk).length;
                    const style = getSpeakerBadgeStyle(spk);
                    return (
                      <div
                        key={spk}
                        className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-3 shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`h-10 w-10 rounded-xl flex items-center justify-center font-bold border ${style.bg} ${style.color} ${style.border}`}
                          >
                            {spk.charAt(0) || "U"}
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-[var(--text-primary)]">{spk}</h4>
                            <p className="text-xs text-[var(--text-secondary)]">{count} dialogue turns</p>
                          </div>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          </BlurFade>
        )}

        {/* ── TAB: RISKS ── */}
        {activeTab === "risks" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {intelligenceData?.risks?.risks?.length > 0 ? (
                <div className="space-y-3">
                  {intelligenceData.risks.risks.map((risk: any, i: number) => (
                    <div
                      key={i}
                      className="rounded-xl border border-rose-500/20 bg-rose-950/10 p-5 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-sm text-rose-400 flex items-center gap-2">
                          <ShieldAlert className="h-4 w-4" /> {risk.risk}
                        </h4>
                        <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase bg-rose-500/20 text-rose-400">
                          {risk.severity || "medium"} severity
                        </span>
                      </div>
                      {risk.mitigation && (
                        <p className="text-xs text-[var(--text-secondary)] pl-6">
                          <strong>Mitigation:</strong> {risk.mitigation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={<ShieldAlert className="h-7 w-7 text-amber-400" />}
                  title="No critical risks detected"
                  description="All discussion points and milestones are operating within healthy parameters."
                />
              )}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: OCR SLIDES ── */}
        {activeTab === "ocr" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {ocrResults.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ocrResults.map((ocr, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between text-xs text-purple-400 font-semibold">
                        <span>Slide / Frame #{ocr.frame_number || i + 1}</span>
                        {ocr.timestamp && <span>{formatTime(ocr.timestamp)}</span>}
                      </div>
                      <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap font-mono bg-[var(--bg-input)] p-3 rounded-lg border border-[var(--border-subtle)]">
                        {ocr.ocr_text || ocr.text}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={<ImageIcon className="h-7 w-7 text-purple-400" />}
                  title="No OCR slides extracted"
                  description="Visual OCR is automatically processed when uploading video recordings or presentation PDFs."
                />
              )}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: AI CHAT ── */}
        {activeTab === "chat" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="rounded-2xl border border-purple-500/20 bg-[var(--bg-card)] backdrop-blur-md flex flex-col h-[550px] overflow-hidden shadow-sm">
              {/* Chat Message History */}
              <div className="flex-1 p-5 overflow-y-auto space-y-4">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex gap-3 ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {msg.sender === "ai" && (
                      <div className="h-8 w-8 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 flex-shrink-0 mt-0.5">
                        <Sparkles className="h-4 w-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-lg rounded-2xl p-4 text-xs leading-relaxed ${
                        msg.sender === "user"
                          ? "bg-purple-600 text-white shadow-lg shadow-purple-600/20 rounded-tr-sm"
                          : "bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-tl-sm"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-purple-500/20 text-[10px] text-purple-400">
                          Sources: {msg.sources.map((s: any) => `[${formatTime(s.start_time)}]`).join(", ")}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {isChatSending && (
                  <div className="flex gap-3 items-center text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                    <span>Thinking with meeting context...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Chat Input Bar */}
              <form
                onSubmit={handleSendChat}
                className="p-3 border-t border-[var(--border-color)] bg-[var(--bg-modal)] flex items-center gap-2"
              >
                <Input
                  type="text"
                  placeholder="Ask a question about this meeting (e.g. 'What were the action items?')..."
                  value={inputQuestion}
                  onChange={(e) => setInputQuestion(e.target.value)}
                  className="flex-1 bg-[var(--bg-input)] border-[var(--border-color)] text-xs text-[var(--text-primary)]"
                />
                <Button
                  type="submit"
                  disabled={!inputQuestion.trim() || isChatSending}
                  size="sm"
                  className="bg-purple-600 hover:bg-purple-500 text-white"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </BlurFade>
        )}
      </div>
    </div>
  );
}
