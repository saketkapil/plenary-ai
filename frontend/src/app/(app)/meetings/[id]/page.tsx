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
  ArrowLeft,
  Upload,
  RefreshCw,
  Sparkles,
  FileText,
  Loader2,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  X,
  Search,
  MessageSquare,
  ListTodo,
  Scale,
  Users,
  ShieldAlert,
  Lightbulb,
  Send,
  User,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";

// ── Status Badge ───────────────────────────────────────────────────────────────
function getStatusBadge(status: string) {
  const map: Record<string, { label: string; cls: string; dot: string }> = {
    completed:          { label: "Completed",    cls: "badge-completed",   dot: "#34D399" },
    summary_ready:      { label: "Completed",    cls: "badge-completed",   dot: "#34D399" },
    embedding_complete: { label: "Completed",    cls: "badge-completed",   dot: "#34D399" },
    processing:         { label: "Processing",   cls: "badge-processing",  dot: "#FBBF24" },
    transcribing:       { label: "Transcribing", cls: "badge-processing",  dot: "#FBBF24" },
    diarizing:          { label: "Diarizing",    cls: "badge-processing",  dot: "#FBBF24" },
    queued:             { label: "Queued",        cls: "badge-queued",      dot: "#A78BFA" },
    uploaded:           { label: "Uploaded",     cls: "badge-uploaded",    dot: "#60A5FA" },
    failed:             { label: "Failed",        cls: "badge-failed",      dot: "#F87171" },
  };
  const s = map[status] || { label: status, cls: "badge-uploaded", dot: "#60A5FA" };
  return (
    <span className={`badge ${s.cls}`}>
      <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: s.dot, display: "inline-block" }} />
      {s.label}
    </span>
  );
}

function formatTime(seconds?: number | null) {
  if (seconds === undefined || seconds === null) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function getSpeakerBadgeStyle(speaker?: string | null) {
  const name = speaker?.trim() || "Speaker 1";
  if (name.includes("1")) return { bg: "rgba(107, 70, 255, 0.18)", color: "#A78BFA", border: "1px solid rgba(107, 70, 255, 0.35)" };
  if (name.includes("2")) return { bg: "rgba(52, 211, 153, 0.18)", color: "#34D399", border: "1px solid rgba(52, 211, 153, 0.35)" };
  if (name.includes("3")) return { bg: "rgba(96, 165, 250, 0.18)", color: "#60A5FA", border: "1px solid rgba(96, 165, 250, 0.35)" };
  if (name.includes("4")) return { bg: "rgba(251, 191, 36, 0.18)", color: "#FBBF24", border: "1px solid rgba(251, 191, 36, 0.35)" };
  return { bg: "rgba(248, 113, 113, 0.18)", color: "#F87171", border: "1px solid rgba(248, 113, 113, 0.35)" };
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
    <div style={{ marginTop: "1.5rem", textAlign: "left" }}>
      <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", fontWeight: 600, marginBottom: "0.5rem" }}>
        Processing Activity Logs
      </p>
      <div
        style={{
          background: "#0C081A",
          border: "1px solid rgba(107, 70, 255, 0.2)",
          borderRadius: "12px",
          padding: "1rem",
          maxHeight: "200px",
          overflowY: "auto",
          fontFamily: "monospace",
          fontSize: "0.78rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.4rem",
        }}
      >
        {logs.length > 0 ? (
          logs.map((log) => {
            const timeStr = new Date(log.created_at).toLocaleTimeString();
            const isError = log.log_level === "ERROR";
            const isWarning = log.log_level === "WARNING";
            let color = "var(--text-muted)";
            if (isError) color = "#EF4444";
            else if (isWarning) color = "#F59E0B";
            else if (log.log_level === "INFO") color = "#10B981";

            return (
              <div key={log.id} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>[{timeStr}]</span>
                <span style={{ color, fontWeight: 700, flexShrink: 0 }}>[{log.stage}]</span>
                <span style={{ color: "var(--text-primary)", wordBreak: "break-word" }}>{log.message}</span>
              </div>
            );
          })
        ) : (
          <div style={{ color: "var(--text-muted)", textAlign: "center" }}>No logs recorded yet.</div>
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

  const ALLOWED = ["audio/mpeg", "audio/wav", "video/mp4", "audio/mp4", "audio/x-m4a", "application/pdf"];

  const handleFile = (f: File) => {
    if (!ALLOWED.includes(f.type)) {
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
    <div
      className="animate-fade-up"
      style={{
        maxWidth: "500px",
        margin: "4rem auto 0",
        padding: "2.5rem 2rem",
        background: "rgba(20, 14, 40, 0.6)",
        border: "1px solid rgba(107, 70, 255, 0.2)",
        borderRadius: "20px",
        boxShadow: "0 20px 80px rgba(0,0,0,0.6)",
      }}
    >
      <h2
        style={{
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontWeight: 800,
          fontSize: "1.4rem",
          color: "var(--text-primary)",
          marginBottom: "0.25rem",
          textAlign: "center",
        }}
      >
        Upload Recording
      </h2>
      <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", textAlign: "center", marginBottom: "2rem" }}>
        Upload media for <strong>{meeting.title}</strong> to initiate AI pipeline analysis
      </p>

      {error && (
        <div
          style={{
            background: "rgba(248,113,113,0.1)",
            border: "1px solid rgba(248,113,113,0.25)",
            borderRadius: "10px",
            padding: "0.65rem 1rem",
            color: "#FCA5A5",
            fontSize: "0.82rem",
            marginBottom: "1.5rem",
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          border: `2px dashed ${file ? "rgba(107,70,255,0.6)" : "rgba(107,70,255,0.25)"}`,
          borderRadius: "14px",
          padding: "2.5rem 1.5rem",
          textAlign: "center",
          background: file ? "rgba(107,70,255,0.06)" : "rgba(255,255,255,0.02)",
          cursor: "pointer",
          marginBottom: "1.5rem",
          transition: "all 200ms ease",
        }}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) handleFile(f);
        }}
      >
        <Upload size={32} color={file ? "#A78BFA" : "#6B46FF"} style={{ margin: "0 auto 0.75rem" }} />
        {file ? (
          <>
            <p style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: "0.875rem", margin: "0 0 0.25rem" }}>
              {file.name}
            </p>
            <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", margin: 0 }}>
              {(file.size / (1024 * 1024)).toFixed(1)} MB
            </p>
          </>
        ) : (
          <>
            <p style={{ color: "var(--text-primary)", fontWeight: 500, fontSize: "0.875rem", margin: "0 0 0.25rem" }}>
              Drop file here or click to browse
            </p>
            <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", margin: 0 }}>
              Supports MP3, WAV, MP4, M4A, PDF — max 500 MB
            </p>
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".mp3,.wav,.mp4,.m4a,.pdf,audio/*,video/mp4"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
      </div>

      {uploading && (
        <div style={{ marginBottom: "1.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.4rem" }}>
            <span style={{ color: "var(--text-secondary)", fontSize: "0.78rem" }}>Uploading…</span>
            <span style={{ color: "var(--color-brand-light)", fontSize: "0.78rem", fontWeight: 600 }}>{progress}%</span>
          </div>
          <div style={{ height: "4px", background: "rgba(107,70,255,0.15)", borderRadius: "2px" }}>
            <div
              style={{
                height: "100%",
                width: `${progress}%`,
                background: "linear-gradient(90deg, #6B46FF, #9333EA)",
                borderRadius: "2px",
                transition: "width 300ms ease",
              }}
            />
          </div>
        </div>
      )}

      <button
        onClick={handleUpload}
        disabled={!file || uploading}
        className="btn-primary"
        style={{
          width: "100%",
          padding: "0.8rem",
          borderRadius: "12px",
          fontSize: "0.9rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "0.5rem",
          cursor: !file || uploading ? "not-allowed" : "pointer",
        }}
      >
        {uploading ? (
          <>
            <Loader2 size={16} style={{ animation: "spin 0.8s linear infinite" }} /> Uploading & Processing…
          </>
        ) : (
          <>
            <Upload size={16} /> Upload & Process
          </>
        )}
      </button>
    </div>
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
  const progressPercent = Math.max(meeting.progress || 0, 5);

  return (
    <div
      className="animate-fade-up"
      style={{
        maxWidth: "600px",
        margin: "4rem auto 0",
        padding: "2.5rem 2rem",
        background: "rgba(20, 14, 40, 0.6)",
        border: "1px solid rgba(107, 70, 255, 0.2)",
        borderRadius: "20px",
        boxShadow: "0 20px 80px rgba(0,0,0,0.6)",
        textAlign: "center",
      }}
    >
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "1rem" }}>
        {isFailed ? (
          <AlertCircle size={42} color="#F87171" />
        ) : (
          <Loader2 size={42} color="#FBBF24" style={{ animation: "spin 1.2s linear infinite" }} />
        )}
      </div>

      <h2
        style={{
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontWeight: 800,
          fontSize: "1.4rem",
          color: "var(--text-primary)",
          marginBottom: "0.5rem",
        }}
      >
        {isFailed ? "Processing Failed" : "Analyzing Your Meeting"}
      </h2>
      <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", marginBottom: "1.5rem" }}>
        {isFailed
          ? "An error occurred during AI analysis. You can attempt a reprocessing retry."
          : `Processing pipeline is active (${meeting.status}). Updates are polled automatically.`}
      </p>

      {/* Progress Bar */}
      <div style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.4rem", fontSize: "0.8rem" }}>
          <span style={{ color: "var(--text-secondary)" }}>Pipeline Progress</span>
          <span style={{ color: isFailed ? "#F87171" : "#FBBF24", fontWeight: 700 }}>
            {isFailed ? "Failed" : `${meeting.progress || 0}%`}
          </span>
        </div>
        <div style={{ height: "8px", background: "rgba(255, 255, 255, 0.08)", borderRadius: "4px" }}>
          <div
            style={{
              height: "100%",
              width: `${progressPercent}%`,
              background: isFailed ? "#F87171" : "linear-gradient(90deg, #FBBF24, #F59E0B)",
              borderRadius: "4px",
              transition: "width 400ms ease-in-out",
            }}
          />
        </div>
      </div>

      {isFailed && meeting.error_message && (
        <div
          style={{
            background: "rgba(248, 113, 113, 0.08)",
            border: "1px solid rgba(248, 113, 113, 0.2)",
            borderRadius: "10px",
            padding: "0.875rem 1rem",
            color: "#FCA5A5",
            fontSize: "0.82rem",
            textAlign: "left",
            marginBottom: "1.5rem",
            maxHeight: "100px",
            overflowY: "auto",
            wordBreak: "break-word",
          }}
        >
          <strong>Error Details:</strong> {meeting.error_message}
        </div>
      )}

      {isFailed && (
        <button
          onClick={onRetry}
          disabled={retrying}
          className="btn-primary"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.5rem",
            padding: "0.7rem 1.5rem",
            borderRadius: "12px",
            fontSize: "0.88rem",
            cursor: retrying ? "not-allowed" : "pointer",
          }}
        >
          {retrying ? (
            <>
              <Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> Retrying…
            </>
          ) : (
            <>
              <RefreshCw size={15} /> Retry Processing
            </>
          )}
        </button>
      )}

      {/* Real-time Activity Logs Console */}
      <ProcessingLogs meetingId={meeting.id} />
    </div>
  );
}

// ── Meeting Workspace Page ─────────────────────────────────────────────────────
export default function MeetingWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const meetingId = parseInt(id, 10);
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [reprocessing, setReprocessing] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<Array<{ sender: "user" | "ai"; text: string; sources?: any[] }>>([
    {
      sender: "ai",
      text: "Hello! I am your AI meeting assistant. Ask me anything about this meeting's decisions, action items, or transcript.",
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

  const isComplete = meeting ? ["completed", "summary_ready", "embedding_complete"].includes(meeting.status) : false;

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
      setChatMessages((prev) => [...prev, { sender: "ai", text: res.answer, sources: res.sources }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { sender: "ai", text: `Sorry, I ran into an error answering your question: ${getErrorMessage(err)}` },
      ]);
    } finally {
      setIsChatSending(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "5rem" }}>
        <Loader2 size={32} color="#6B46FF" style={{ animation: "spin 0.8s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── Verify Meeting Existence (404 / Missing) ──────────────────────────────
  const is404 = (error as any)?.response?.status === 404;
  if (is404) {
    return (
      <div style={{ textAlign: "center", padding: "4rem" }}>
        <AlertCircle size={36} color="#F87171" style={{ marginBottom: "1rem", margin: "0 auto" }} />
        <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1.35rem", color: "var(--text-primary)", marginTop: "1rem" }}>
          This meeting has not been created yet
        </h2>
        <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", margin: "0.5rem 0 1.5rem" }}>
          The meeting you are trying to access does not exist or has been deleted.
        </p>
        <button
          disabled
          className="btn-primary"
          style={{ padding: "0.6rem 1.2rem", fontSize: "0.85rem", opacity: 0.5, cursor: "not-allowed", display: "inline-flex", alignItems: "center", gap: "0.5rem", margin: "0 auto" }}
        >
          <Upload size={16} /> Upload File
        </button>
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <div style={{ textAlign: "center", padding: "4rem" }}>
        <AlertCircle size={36} color="#F87171" style={{ marginBottom: "1rem", margin: "0 auto" }} />
        <p style={{ color: "#F87171", fontWeight: 600 }}>Meeting not found or unauthorized</p>
        <button
          onClick={() => router.push("/meetings")}
          className="btn-primary"
          style={{ marginTop: "1rem", padding: "0.6rem 1.2rem", fontSize: "0.85rem" }}
        >
          Back to Meetings
        </button>
      </div>
    );
  }

  // ── Enforce Upload Flow ────────────────────────────────────────────────────
  if (!meeting.file_key) {
    return (
      <MeetingUploadScreen
        meeting={meeting}
        onUploaded={() => queryClient.invalidateQueries({ queryKey: ["meeting", meetingId] })}
      />
    );
  }

  // ── Enforce Processing Flow ────────────────────────────────────────────────
  if (!isComplete) {
    return (
      <MeetingProcessingScreen
        meeting={meeting}
        onRetry={handleRetry}
        retrying={retrying}
      />
    );
  }

  // ── Workspace Screen (Gated and Complete) ──────────────────────────────────
  return (
    <div style={{ maxWidth: "1150px", margin: "0 auto" }}>
      {/* ── Meeting Workspace Header ───────────────────────────────── */}
      <div className="animate-fade-up" style={{ marginBottom: "1.5rem" }}>
        <button
          onClick={() => router.back()}
          style={{ display: "flex", alignItems: "center", gap: "0.4rem", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "0.85rem", padding: 0, marginBottom: "1rem" }}
        >
          <ArrowLeft size={15} /> Back
        </button>

        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.4rem" }}>
              <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: "1.6rem", color: "var(--text-primary)", margin: 0 }}>
                {meeting.title}
              </h1>
              {getStatusBadge(meeting.status)}
            </div>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>
              {meeting.description || "AI-powered Meeting Intelligence Workspace"}
            </p>
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button
              onClick={handleReprocess}
              disabled={reprocessing}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.55rem 0.9rem",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(107,70,255,0.15)",
                borderRadius: "9px",
                color: "var(--text-secondary)",
                fontSize: "0.82rem",
                cursor: reprocessing ? "not-allowed" : "pointer",
              }}
            >
              {reprocessing ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> : <RefreshCw size={13} />}
              Reprocess
            </button>
            <button
              onClick={handleRunIntelligence}
              disabled={intelligenceLoading}
              className="btn-primary"
              style={{ display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.55rem 1rem", fontSize: "0.82rem" }}
            >
              {intelligenceLoading ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> : <Sparkles size={13} />}
              {intelligenceLoading ? "Analyzing…" : "Run Full Intelligence"}
            </button>
          </div>
        </div>
      </div>

      {/* ── Sub-navigation Workspace Tabs Bar ──────────────────────── */}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          borderBottom: "1px solid rgba(107,70,255,0.15)",
          marginBottom: "1.75rem",
          overflowX: "auto",
          paddingBottom: "2px",
        }}
      >
        {[
          { id: "overview",    label: "Overview",     icon: FileText },
          { id: "transcript",  label: "Transcript",   icon: FileText },
          { id: "summary",     label: "Summary",      icon: Sparkles },
          { id: "actions",     label: "Actions",      icon: ListTodo },
          { id: "decisions",   label: "Decisions",    icon: Scale },
          { id: "timeline",    label: "Timeline",     icon: Clock },
          { id: "speakers",    label: "Speakers",     icon: Users },
          { id: "risks",       label: "Risks",        icon: ShieldAlert },
          { id: "ocr",         label: "OCR Slides",   icon: ImageIcon },
          { id: "chat",        label: "AI Chat",      icon: MessageSquare },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as WorkspaceTab)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.45rem",
                padding: "0.75rem 1rem",
                background: isActive ? "rgba(107, 70, 255, 0.15)" : "transparent",
                border: "none",
                borderBottom: isActive ? "2px solid #6B46FF" : "2px solid transparent",
                borderRadius: "8px 8px 0 0",
                color: isActive ? "#A78BFA" : "var(--text-secondary)",
                fontWeight: isActive ? 700 : 500,
                fontSize: "0.85rem",
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 150ms ease",
              }}
            >
              <tab.icon size={15} color={isActive ? "#A78BFA" : "var(--text-muted)"} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: OVERVIEW ────────────────────────────────────────── */}
      {activeTab === "overview" && (
        <div className="animate-fade-up" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* Executive Brief Card */}
          <div
            style={{
              background: "rgba(107, 70, 255, 0.06)",
              border: "1px solid rgba(107, 70, 255, 0.18)",
              borderRadius: "16px",
              padding: "1.5rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.75rem" }}>
              <Sparkles size={18} color="#A78BFA" />
              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", margin: 0 }}>
                Executive Brief
              </h3>
            </div>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: "1.6", margin: 0 }}>
              {intelligenceData?.summary?.executive_summary ||
                summaries[0]?.content ||
                meeting.description ||
                "No executive summary generated yet. Click 'Run Full Intelligence' to generate analysis."}
            </p>
          </div>

          {/* Quick Insights Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
            <div
              onClick={() => setActiveTab("actions")}
              style={{
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(52, 211, 153, 0.2)",
                borderRadius: "14px",
                padding: "1.25rem",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                <span style={{ color: "#34D399", fontWeight: 700, fontSize: "1.25rem" }}>
                  {actionItems.length || intelligenceData?.action_items?.total || 0} Action Items
                </span>
                <ListTodo size={20} color="#34D399" />
              </div>
              <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", margin: 0 }}>Click to view action items table</p>
            </div>

            <div
              onClick={() => setActiveTab("decisions")}
              style={{
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(167, 139, 250, 0.2)",
                borderRadius: "14px",
                padding: "1.25rem",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                <span style={{ color: "#A78BFA", fontWeight: 700, fontSize: "1.25rem" }}>
                  {keyDecisions.length || intelligenceData?.decisions?.total || 0} Decisions
                </span>
                <Scale size={20} color="#A78BFA" />
              </div>
              <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", margin: 0 }}>Click to view decisions & citations</p>
            </div>

            <div
              onClick={() => setActiveTab("risks")}
              style={{
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(251, 191, 36, 0.2)",
                borderRadius: "14px",
                padding: "1.25rem",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                <span style={{ color: "#FBBF24", fontWeight: 700, fontSize: "1.25rem" }}>
                  {intelligenceData?.risks?.total || 0} Risks Detected
                </span>
                <ShieldAlert size={20} color="#FBBF24" />
              </div>
              <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", margin: 0 }}>Click to view risk analysis & mitigations</p>
            </div>
          </div>

          {/* Quick Action Navigation Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem" }}>
            {[
              { title: "Full Transcript", desc: "Read transcript with speaker tags", tab: "transcript", icon: FileText, color: "#60A5FA" },
              { title: "Meeting Summary", desc: "View key points & highlights", tab: "summary", icon: Sparkles, color: "#A78BFA" },
              { title: "Ask AI Assistant", desc: "Chat over meeting transcript", tab: "chat", icon: MessageSquare, color: "#34D399" },
            ].map((item) => (
              <div
                key={item.title}
                onClick={() => setActiveTab(item.tab as WorkspaceTab)}
                style={{
                  background: "rgba(255, 255, 255, 0.02)",
                  border: "1px solid rgba(255, 255, 255, 0.06)",
                  borderRadius: "14px",
                  padding: "1.25rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.875rem",
                }}
              >
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: `${item.color}15`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <item.icon size={20} color={item.color} />
                </div>
                <div>
                  <p style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "0.875rem", margin: 0 }}>{item.title}</p>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", margin: "0.2rem 0 0" }}>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 2: TRANSCRIPT ──────────────────────────────────────── */}
      {activeTab === "transcript" && (
        <div className="animate-fade-up" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {/* Search bar */}
          <div style={{ position: "relative" }}>
            <Search size={16} style={{ position: "absolute", left: "1rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
            <input
              type="text"
              placeholder="Search transcript by keyword or speaker…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px solid rgba(107, 70, 255, 0.2)",
                borderRadius: "12px",
                padding: "0.75rem 1rem 0.75rem 2.5rem",
                color: "var(--text-primary)",
                fontSize: "0.875rem",
                outline: "none",
              }}
            />
          </div>

          {/* Speaker Filter Pills */}
          {(() => {
            const uniqueSpeakers = Array.from(new Set(transcriptSegments.map((s) => s.speaker || "Speaker 1")));
            return uniqueSpeakers.length > 0 ? (
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
                <button
                  type="button"
                  onClick={() => setSelectedSpeaker("all")}
                  style={{
                    padding: "0.35rem 0.85rem",
                    borderRadius: "20px",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    background: selectedSpeaker === "all" ? "rgba(107,70,255,0.25)" : "rgba(255,255,255,0.05)",
                    color: selectedSpeaker === "all" ? "#A78BFA" : "var(--text-secondary)",
                    border: selectedSpeaker === "all" ? "1px solid rgba(107,70,255,0.5)" : "1px solid rgba(255,255,255,0.1)",
                    cursor: "pointer",
                  }}
                >
                  All Speakers ({transcriptSegments.length})
                </button>
                {uniqueSpeakers.map((spk) => {
                  const count = transcriptSegments.filter((s) => s.speaker === spk).length;
                  const isSel = selectedSpeaker === spk;
                  const style = getSpeakerBadgeStyle(spk);
                  return (
                    <button
                      key={spk}
                      type="button"
                      onClick={() => setSelectedSpeaker(spk)}
                      style={{
                        padding: "0.35rem 0.85rem",
                        borderRadius: "20px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        background: isSel ? style.bg : "rgba(255,255,255,0.05)",
                        color: isSel ? style.color : "var(--text-secondary)",
                        border: isSel ? style.border : "1px solid rgba(255,255,255,0.1)",
                        cursor: "pointer",
                      }}
                    >
                      {spk} ({count})
                    </button>
                  );
                })}
              </div>
            ) : null;
          })()}

          {/* Transcript List */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.02)",
              border: "1px solid rgba(107, 70, 255, 0.1)",
              borderRadius: "16px",
              padding: "1.5rem",
              maxHeight: "550px",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
            }}
          >
            {transcriptSegments.length > 0 ? (
              transcriptSegments
                .filter((s) => selectedSpeaker === "all" || s.speaker === selectedSpeaker)
                .filter((s) => !searchQuery || s.text.toLowerCase().includes(searchQuery.toLowerCase()) || s.speaker.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((seg, idx) => {
                  const badgeStyle = getSpeakerBadgeStyle(seg.speaker);
                  return (
                    <div key={seg.id || idx} style={{ display: "flex", gap: "1rem", borderBottom: "1px solid rgba(255,255,255,0.04)", paddingBottom: "0.875rem" }}>
                      <div style={{ width: "90px", flexShrink: 0 }}>
                        <span style={{ fontSize: "0.75rem", fontFamily: "monospace", color: "#A78BFA", background: "rgba(107,70,255,0.12)", padding: "0.2rem 0.5rem", borderRadius: "6px" }}>
                          {formatTime(seg.start_time || idx * 120)}
                        </span>
                      </div>
                      <div style={{ flex: 1 }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.3rem",
                            padding: "0.2rem 0.6rem",
                            borderRadius: "8px",
                            fontSize: "0.78rem",
                            fontWeight: 700,
                            background: badgeStyle.bg,
                            color: badgeStyle.color,
                            border: badgeStyle.border,
                            marginBottom: "0.35rem",
                          }}
                        >
                          <User size={12} /> {seg.speaker}
                        </span>
                        <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", lineHeight: "1.6", margin: 0 }}>
                          {seg.text}
                        </p>
                      </div>
                    </div>
                  );
                })
            ) : meeting.transcript ? (
              meeting.transcript.split("\n\n").map((para, i) => {
                const spkName = `Speaker ${(i % 2) + 1}`;
                const badgeStyle = getSpeakerBadgeStyle(spkName);
                return (
                  <div key={i} style={{ display: "flex", gap: "1rem", borderBottom: "1px solid rgba(255,255,255,0.04)", paddingBottom: "0.875rem" }}>
                    <div style={{ width: "80px", flexShrink: 0 }}>
                      <span style={{ fontSize: "0.75rem", fontFamily: "monospace", color: "#A78BFA", background: "rgba(107,70,255,0.12)", padding: "0.2rem 0.5rem", borderRadius: "6px" }}>
                        {formatTime(i * 120)}
                      </span>
                    </div>
                    <div style={{ flex: 1 }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.3rem",
                          padding: "0.2rem 0.6rem",
                          borderRadius: "8px",
                          fontSize: "0.78rem",
                          fontWeight: 700,
                          background: badgeStyle.bg,
                          color: badgeStyle.color,
                          border: badgeStyle.border,
                          marginBottom: "0.35rem",
                        }}
                      >
                        <User size={12} /> {spkName}
                      </span>
                      <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", lineHeight: "1.6", margin: 0 }}>
                        {para}
                      </p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--text-muted)" }}>
                No transcript available for this meeting yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: SUMMARY ─────────────────────────────────────────── */}
      {activeTab === "summary" && (
        <div className="animate-fade-up" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(107,70,255,0.12)", borderRadius: "16px", padding: "1.5rem" }}>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", marginBottom: "0.75rem" }}>
              Executive Brief & Meeting Summary
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: "1.7", margin: "0 0 1.25rem" }}>
              {summaries[0]?.content ||
                intelligenceData?.summary?.executive_summary ||
                "No summaries extracted yet. Click 'Run Full Intelligence'."}
            </p>

            <h4 style={{ color: "var(--color-brand-light)", fontSize: "0.875rem", fontWeight: 700, marginBottom: "0.5rem" }}>
              Key Topics
            </h4>
            <ul style={{ color: "var(--text-secondary)", fontSize: "0.85rem", lineHeight: "1.6", margin: 0, paddingLeft: "1.2rem" }}>
              {Array.isArray(summaries[0]?.key_points) ? (
                summaries[0].key_points.map((pt: string, i: number) => <li key={i}>{pt}</li>)
              ) : typeof summaries[0]?.key_points === "string" ? (
                <li>{summaries[0].key_points}</li>
              ) : Array.isArray(intelligenceData?.summary?.key_points) ? (
                intelligenceData.summary.key_points.map((pt: string, i: number) => <li key={i}>{pt}</li>)
              ) : (
                <li>No key topics identified.</li>
              )}
            </ul>
          </div>

          {meetingQuestions.length > 0 && (
            <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(107,70,255,0.12)", borderRadius: "16px", padding: "1.5rem" }}>
              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", marginBottom: "1rem" }}>
                Key Questions & Answers Extracted
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
                {meetingQuestions.map((q, idx) => (
                  <div key={q.id || idx} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "12px", padding: "1rem" }}>
                    <p style={{ color: "#A78BFA", fontWeight: 700, fontSize: "0.875rem", margin: "0 0 0.35rem" }}>
                      Q: {q.question}
                    </p>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", lineHeight: "1.6", margin: 0 }}>
                      {q.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: ACTIONS (ACTION ITEMS) ──────────────────────────── */}
      {activeTab === "actions" && (
        <div className="animate-fade-up" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(107,70,255,0.12)", borderRadius: "16px", overflow: "hidden" }}>
          <div style={{ padding: "1.25rem 1.5rem", borderBottom: "1px solid rgba(107,70,255,0.08)" }}>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", margin: 0 }}>
              Action Items
            </h3>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(107,70,255,0.08)", background: "rgba(255,255,255,0.02)" }}>
                <th style={{ padding: "0.75rem 1.25rem", color: "var(--text-muted)", fontSize: "0.75rem", textTransform: "uppercase" }}>Task</th>
                <th style={{ padding: "0.75rem 1.25rem", color: "var(--text-muted)", fontSize: "0.75rem", textTransform: "uppercase" }}>Assignee</th>
                <th style={{ padding: "0.75rem 1.25rem", color: "var(--text-muted)", fontSize: "0.75rem", textTransform: "uppercase" }}>Due Date</th>
                <th style={{ padding: "0.75rem 1.25rem", color: "var(--text-muted)", fontSize: "0.75rem", textTransform: "uppercase" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {actionItems.length > 0 ? (
                actionItems.map((item, idx) => (
                  <tr key={item.id || idx} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                    <td style={{ padding: "1rem 1.25rem", color: "var(--text-primary)", fontWeight: 500, fontSize: "0.875rem" }}>
                      {item.description || item.task}
                    </td>
                    <td style={{ padding: "1rem 1.25rem", color: "var(--color-brand-light)", fontSize: "0.85rem" }}>
                      {item.assignee || "—"}
                    </td>
                    <td style={{ padding: "1rem 1.25rem", color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                      {item.due_date || "—"}
                    </td>
                    <td style={{ padding: "1rem 1.25rem" }}>
                      <span className="badge badge-queued">{item.status || "Pending"}</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} style={{ padding: "2rem", color: "var(--text-muted)", textAlign: "center" }}>
                    No action items identified for this meeting.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── TAB 5: DECISIONS ───────────────────────────────────────── */}
      {activeTab === "decisions" && (
        <div className="animate-fade-up" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {keyDecisions.length > 0 ? (
            keyDecisions.map((d, idx) => (
              <div
                key={d.id || idx}
                style={{
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(167, 139, 250, 0.2)",
                  borderRadius: "14px",
                  padding: "1.25rem",
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "1rem",
                }}
              >
                <div>
                  <p style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "0.92rem", margin: "0 0 0.35rem" }}>
                    {idx + 1}. {d.decision || d.description}
                  </p>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", margin: 0 }}>
                    Speaker: <span style={{ color: "#A78BFA", fontWeight: 600 }}>{d.speaker || "—"}</span>
                  </p>
                </div>
                {d.timestamp && (
                  <span style={{ fontFamily: "monospace", fontSize: "0.78rem", color: "#34D399", background: "rgba(52,211,153,0.12)", padding: "0.25rem 0.6rem", borderRadius: "6px" }}>
                    {typeof d.timestamp === "number" ? formatTime(d.timestamp) : d.timestamp}
                  </span>
                )}
              </div>
            ))
          ) : (
            <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
              No decisions identified for this meeting.
            </div>
          )}
        </div>
      )}

      {/* ── TAB 6: TIMELINE ────────────────────────────────────────── */}
      {activeTab === "timeline" && (
        <div className="animate-fade-up" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(107,70,255,0.12)", borderRadius: "16px", padding: "1.5rem" }}>
          <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", marginBottom: "1.25rem" }}>
            AI-Extracted Meeting Timeline
          </h3>

          {intelligenceData?.timeline?.events && intelligenceData.timeline.events.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem", borderLeft: "2px solid rgba(107,70,255,0.3)", paddingLeft: "1.25rem" }}>
              {intelligenceData.timeline.events.map((event: any, idx: number) => (
                <div key={idx} style={{ position: "relative" }}>
                  <div style={{ position: "absolute", left: "-1.65rem", top: "4px", width: "10px", height: "10px", borderRadius: "50%", background: "#6B46FF" }} />
                  <span style={{ fontFamily: "monospace", fontSize: "0.78rem", color: "#A78BFA", fontWeight: 600 }}>
                    {formatTime(event.timestamp)}
                  </span>
                  <p style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "0.875rem", margin: "0.2rem 0 0.1rem" }}>
                    {event.event_type.replace("_", " ").toUpperCase()}
                  </p>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.82rem", margin: 0 }}>
                    {event.description}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: "center", padding: "2rem", color: "var(--text-muted)" }}>
              No timeline events available yet. Click 'Run Full Intelligence' to generate timeline analysis.
            </div>
          )}
        </div>
      )}

      {/* ── TAB 7: SPEAKERS (SPEAKER INSIGHTS) ─────────────────────── */}
      {activeTab === "speakers" && (
        <div className="animate-fade-up">
          {(() => {
            const hasStaticInsights = intelligenceData?.speaker_insights?.speakers && intelligenceData.speaker_insights.speakers.length > 0;
            let speakersList = hasStaticInsights ? intelligenceData.speaker_insights.speakers : [];
            
            if (!hasStaticInsights) {
              if (transcriptSegments.length > 0) {
                const uniqueSpeakers = Array.from(new Set(transcriptSegments.map((s) => s.speaker || "Speaker 1")));
                const totalWords = transcriptSegments.reduce((acc, s) => acc + (s.text ? s.text.split(/\s+/).filter(Boolean).length : 0), 0);
                speakersList = uniqueSpeakers.map((spk) => {
                  const spkSegs = transcriptSegments.filter((s) => s.speaker === spk);
                  const wordCount = spkSegs.reduce((acc, s) => acc + (s.text ? s.text.split(/\s+/).filter(Boolean).length : 0), 0);
                  return {
                    speaker: spk,
                    talk_time_pct: totalWords > 0 ? (wordCount / totalWords) * 100 : 0,
                    word_count: wordCount,
                    sentiment: "Neutral",
                  };
                });
              } else if (meeting?.transcript) {
                const paragraphs = meeting.transcript.split("\n\n").filter(Boolean);
                const totalWords = paragraphs.reduce((acc, p) => acc + p.split(/\s+/).filter(Boolean).length, 0);
                let spk1Words = 0;
                let spk2Words = 0;
                paragraphs.forEach((p, i) => {
                  const words = p.split(/\s+/).filter(Boolean).length;
                  if (i % 2 === 0) spk1Words += words;
                  else spk2Words += words;
                });
                speakersList = [
                  { speaker: "Speaker 1", talk_time_pct: totalWords > 0 ? (spk1Words / totalWords) * 100 : 0, word_count: spk1Words, sentiment: "Neutral" },
                  { speaker: "Speaker 2", talk_time_pct: totalWords > 0 ? (spk2Words / totalWords) * 100 : 0, word_count: spk2Words, sentiment: "Neutral" }
                ];
              }
            }

            return speakersList.length > 0 ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1rem" }}>
                {speakersList.map((spk: any, idx: number) => {
                  const colors = ["#6B46FF", "#34D399", "#A78BFA", "#F59E0B", "#EF4444"];
                  const spkColor = colors[idx % colors.length];
                  return (
                    <div key={spk.speaker} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(107,70,255,0.12)", borderRadius: "16px", padding: "1.25rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
                        <div style={{ width: "40px", height: "40px", borderRadius: "12px", background: `${spkColor}15`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <User size={20} color={spkColor} />
                        </div>
                        <div>
                          <p style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.9rem", margin: 0 }}>{spk.speaker}</p>
                          <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", margin: 0 }}>Sentiment: {spk.sentiment}</p>
                        </div>
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.4rem" }}>
                        <span>Talk Time</span>
                        <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{spk.talk_time_pct.toFixed(0)}%</span>
                      </div>
                      <div style={{ height: "6px", background: "rgba(255,255,255,0.08)", borderRadius: "3px", overflow: "hidden", marginBottom: "1rem" }}>
                        <div style={{ height: "100%", width: `${spk.talk_time_pct}%`, background: spkColor, borderRadius: "3px" }} />
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        <span>Word Count:</span>
                        <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{spk.word_count} words</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
                No speaker insights available yet. Click 'Run Full Intelligence' to generate speaker analysis.
              </div>
            );
          })()}
        </div>
      )}

      {/* ── TAB 8: RISKS & RECOMMENDATIONS ──────────────────────────── */}
      {activeTab === "risks" && (
        <div className="animate-fade-up" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {/* Risks */}
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(251,191,36,0.2)", borderRadius: "16px", padding: "1.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
              <ShieldAlert size={18} color="#FBBF24" />
              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", margin: 0 }}>
                Identified Risks & Blockers
              </h3>
            </div>

            {intelligenceData?.risks?.risks && intelligenceData.risks.risks.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {intelligenceData.risks.risks.map((risk: any, idx: number) => {
                  const isCritical = risk.severity === "critical";
                  const isHigh = risk.severity === "high";
                  const bgColor = isCritical ? "rgba(239, 68, 68, 0.08)" : isHigh ? "rgba(248, 113, 113, 0.06)" : "rgba(251, 191, 36, 0.06)";
                  const borderColor = isCritical ? "rgba(239, 68, 68, 0.25)" : isHigh ? "rgba(248, 113, 113, 0.2)" : "rgba(251, 191, 36, 0.2)";
                  const textColor = isCritical ? "#EF4444" : isHigh ? "#F87171" : "#FBBF24";

                  return (
                    <div key={idx} style={{ background: bgColor, border: `1px solid ${borderColor}`, borderRadius: "10px", padding: "0.875rem 1rem" }}>
                      <span style={{ color: textColor, fontWeight: 700, fontSize: "0.75rem", textTransform: "uppercase" }}>
                        {risk.severity} Severity
                      </span>
                      <p style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: "0.875rem", margin: "0.2rem 0 0.1rem" }}>
                        {risk.description}
                      </p>
                      {risk.mitigation && (
                        <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", margin: "0.25rem 0 0" }}>
                          <strong>Mitigation:</strong> {risk.mitigation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
                No risks detected or intelligence analysis not run yet.
              </div>
            )}
          </div>

          {/* Recommendations */}
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(52,211,153,0.2)", borderRadius: "16px", padding: "1.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
              <Lightbulb size={18} color="#34D399" />
              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1rem", color: "var(--text-primary)", margin: 0 }}>
                Smart Recommendations
              </h3>
            </div>

            {intelligenceData?.recommendations?.recommendations && intelligenceData.recommendations.recommendations.length > 0 ? (
              <ol style={{ color: "var(--text-secondary)", fontSize: "0.875rem", lineHeight: "1.7", margin: 0, paddingLeft: "1.2rem" }}>
                {intelligenceData.recommendations.recommendations.map((rec: any, idx: number) => (
                  <li key={idx} style={{ marginBottom: "0.5rem" }}>
                    <strong>{rec.title}</strong>: {rec.detail}
                  </li>
                ))}
              </ol>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
                No smart recommendations available yet. Click 'Run Full Intelligence'.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 9: OCR SLIDES ───────────────────────────────────────── */}
      {activeTab === "ocr" && (
        <div className="animate-fade-up" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div
            style={{
              background: "rgba(255, 255, 255, 0.02)",
              border: "1px solid rgba(107, 70, 255, 0.1)",
              borderRadius: "16px",
              padding: "1.5rem",
              maxHeight: "550px",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "1.25rem",
            }}
          >
            {ocrResults.length > 0 ? (
              ocrResults.map((region, idx) => (
                <div key={region.id || idx} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "12px", padding: "1rem", display: "flex", gap: "1rem" }}>
                  <div style={{ width: "90px", flexShrink: 0 }}>
                    <span style={{ fontSize: "0.75rem", fontFamily: "monospace", color: "#A78BFA", background: "rgba(107,70,255,0.12)", padding: "0.25rem 0.6rem", borderRadius: "6px" }}>
                      {formatTime(region.frame_timestamp)}
                    </span>
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ color: "var(--text-primary)", fontSize: "0.875rem", lineHeight: "1.6", margin: "0 0 0.5rem", whiteSpace: "pre-wrap" }}>
                      {region.text}
                    </p>
                    {region.confidence !== null && (
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        OCR Confidence: {(region.confidence * 100).toFixed(0)}%
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
                No slide text or OCR regions extracted for this meeting.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 10: AI CHAT ─────────────────────────────────────────── */}
      {activeTab === "chat" && (
        <div
          className="animate-fade-up"
          style={{
            background: "rgba(20, 14, 40, 0.6)",
            border: "1px solid rgba(107, 70, 255, 0.2)",
            borderRadius: "18px",
            display: "flex",
            flexDirection: "column",
            height: "550px",
            overflow: "hidden",
          }}
        >
          {/* Messages */}
          <div style={{ flex: 1, padding: "1.5rem", overflowY: "auto", display: "flex", flexDirection: "column", gap: "1rem" }}>
            {chatMessages.map((msg, i) => (
              <div
                key={i}
                style={{
                  alignSelf: msg.sender === "user" ? "flex-end" : "flex-start",
                  maxWidth: "80%",
                  background: msg.sender === "user" ? "linear-gradient(135deg, #6B46FF, #9333EA)" : "rgba(255, 255, 255, 0.05)",
                  border: msg.sender === "user" ? "none" : "1px solid rgba(255, 255, 255, 0.08)",
                  borderRadius: msg.sender === "user" ? "16px 16px 2px 16px" : "16px 16px 16px 2px",
                  padding: "1rem 1.25rem",
                  color: "var(--text-primary)",
                  fontSize: "0.875rem",
                  lineHeight: "1.6",
                }}
              >
                {msg.text}

                {/* Citation Sources */}
                {msg.sources && msg.sources.length > 0 && (
                  <div style={{ marginTop: "0.75rem", paddingTop: "0.5rem", borderTop: "1px solid rgba(255, 255, 255, 0.1)" }}>
                    <p style={{ color: "#A78BFA", fontSize: "0.75rem", fontWeight: 700, margin: "0 0 0.35rem" }}>Citations & Timestamps:</p>
                    {msg.sources.map((s, idx) => (
                      <div key={idx} style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                        <span style={{ color: "#34D399", fontFamily: "monospace" }}>[{formatTime(s.start_time)}]</span>
                        <span>[{s.speaker || "Speaker 1"}]</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {isChatSending && (
              <div style={{ alignSelf: "flex-start", background: "rgba(255, 255, 255, 0.05)", padding: "0.75rem 1rem", borderRadius: "12px", display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--text-muted)", fontSize: "0.85rem" }}>
                <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> AI is searching transcript and generating response…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input Box */}
          <form onSubmit={handleSendChat} style={{ display: "flex", gap: "0.75rem", padding: "1rem 1.25rem", borderTop: "1px solid rgba(107, 70, 255, 0.15)", background: "rgba(15, 10, 30, 0.8)" }}>
            <input
              type="text"
              placeholder="Ask a question about this meeting's decisions, action items, or transcript…"
              value={inputQuestion}
              onChange={(e) => setInputQuestion(e.target.value)}
              disabled={isChatSending}
              style={{
                flex: 1,
                background: "rgba(255, 255, 255, 0.05)",
                border: "1px solid rgba(107, 70, 255, 0.2)",
                borderRadius: "12px",
                padding: "0.75rem 1rem",
                color: "var(--text-primary)",
                fontSize: "0.875rem",
                outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={!inputQuestion.trim() || isChatSending}
              className="btn-primary"
              style={{ padding: "0.75rem 1.25rem", borderRadius: "12px", display: "flex", alignItems: "center", gap: "0.4rem" }}
            >
              <Send size={16} /> Send
            </button>
          </form>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
