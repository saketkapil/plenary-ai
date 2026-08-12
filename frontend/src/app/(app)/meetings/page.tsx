"use client";

import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api, getErrorMessage } from "@/lib/api";
import { Meeting, MeetingCreate } from "@/types";
import {
  Plus,
  Video,
  Upload,
  Trash2,
  Search,
  Filter,
  Loader2,
  Calendar,
  FileAudio,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

// ── Status helpers ─────────────────────────────────────────────────────────────
const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "completed", label: "Completed" },
  { value: "processing", label: "Processing" },
  { value: "uploaded", label: "Uploaded" },
  { value: "queued", label: "Queued" },
  { value: "failed", label: "Failed" },
];

function getStatusBadge(status: string) {
  const map: Record<string, { label: string; cls: string; dot: string }> = {
    completed:         { label: "Completed",   cls: "badge-completed",   dot: "#34D399" },
    summary_ready:     { label: "Ready",        cls: "badge-completed",   dot: "#34D399" },
    embedding_complete:{ label: "Ready",        cls: "badge-completed",   dot: "#34D399" },
    processing:        { label: "Processing",  cls: "badge-processing",  dot: "#FBBF24" },
    transcribing:      { label: "Transcribing",cls: "badge-transcribing",dot: "#FBBF24" },
    queued:            { label: "Queued",       cls: "badge-queued",      dot: "#A78BFA" },
    uploaded:          { label: "Uploaded",    cls: "badge-uploaded",    dot: "#60A5FA" },
    failed:            { label: "Failed",       cls: "badge-failed",      dot: "#F87171" },
    diarizing:         { label: "Diarizing",   cls: "badge-processing",  dot: "#FBBF24" },
  };
  const s = map[status] || { label: status, cls: "badge-uploaded", dot: "#60A5FA" };
  return (
    <span className={`badge ${s.cls}`}>
      <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: s.dot, display: "inline-block" }} />
      {s.label}
    </span>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatFileSize(bytes?: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Upload File Modal ──────────────────────────────────────────────────────────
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
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
      setUploading(false);
    }
  };

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: "1rem" }}
      onClick={(e) => { if (e.target === e.currentTarget && !uploading) onClose(); }}
    >
      <div
        className="animate-fade-up"
        style={{ background: "rgba(18, 12, 36, 0.98)", border: "1px solid rgba(107,70,255,0.25)", borderRadius: "20px", padding: "2rem", width: "100%", maxWidth: "420px", boxShadow: "0 20px 80px rgba(0,0,0,0.6)" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem" }}>
          <div>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1.1rem", color: "var(--text-primary)", margin: 0 }}>Upload File</h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", margin: "0.2rem 0 0" }}>{meeting.title}</p>
          </div>
          {!uploading && (
            <button onClick={onClose} style={{ background: "rgba(255,255,255,0.06)", border: "none", borderRadius: "8px", width: "32px", height: "32px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
              <X size={16} />
            </button>
          )}
        </div>

        {error && (
          <div style={{ background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.25)", borderRadius: "10px", padding: "0.65rem 1rem", color: "#FCA5A5", fontSize: "0.82rem", marginBottom: "1rem" }}>
            {error}
          </div>
        )}

        {/* Drop zone */}
        <div
          style={{
            border: `2px dashed ${file ? "rgba(107,70,255,0.5)" : "rgba(107,70,255,0.2)"}`,
            borderRadius: "14px",
            padding: "2rem",
            textAlign: "center",
            background: file ? "rgba(107,70,255,0.06)" : "rgba(255,255,255,0.02)",
            cursor: "pointer",
            transition: "all 200ms ease",
            marginBottom: "1rem",
          }}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        >
          <Upload size={28} color={file ? "#A78BFA" : "#6B46FF"} style={{ margin: "0 auto 0.75rem" }} />
          {file ? (
            <>
              <p style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: "0.875rem", margin: "0 0 0.25rem" }}>{file.name}</p>
              <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", margin: 0 }}>{formatFileSize(file.size)}</p>
            </>
          ) : (
            <>
              <p style={{ color: "var(--text-primary)", fontWeight: 500, fontSize: "0.875rem", margin: "0 0 0.25rem" }}>Drop file here or click to browse</p>
              <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", margin: 0 }}>MP3, WAV, MP4, M4A, PDF — max 500 MB</p>
            </>
          )}
          <input ref={fileInputRef} type="file" accept=".mp3,.wav,.mp4,.m4a,.pdf,audio/*,video/mp4" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        </div>

        {uploading && (
          <div style={{ marginBottom: "1rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.4rem" }}>
              <span style={{ color: "var(--text-secondary)", fontSize: "0.78rem" }}>Uploading…</span>
              <span style={{ color: "var(--color-brand-light)", fontSize: "0.78rem", fontWeight: 600 }}>{progress}%</span>
            </div>
            <div style={{ height: "4px", background: "rgba(107,70,255,0.15)", borderRadius: "2px" }}>
              <div style={{ height: "100%", width: `${progress}%`, background: "linear-gradient(90deg, #6B46FF, #9333EA)", borderRadius: "2px", transition: "width 300ms ease" }} />
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button onClick={onClose} disabled={uploading} style={{ flex: 1, padding: "0.7rem", borderRadius: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-secondary)", fontWeight: 500, cursor: uploading ? "not-allowed" : "pointer", fontSize: "0.875rem", opacity: uploading ? 0.5 : 1 }}>
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={!file || uploading}
            style={{ flex: 2, padding: "0.7rem", borderRadius: "10px", background: "linear-gradient(135deg, #6B46FF, #9333EA)", border: "none", color: "white", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, cursor: (!file || uploading) ? "not-allowed" : "pointer", fontSize: "0.875rem", opacity: (!file || uploading) ? 0.6 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}
          >
            {uploading ? <><Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> Uploading…</> : <><Upload size={15} /> Upload File</>}
          </button>
        </div>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// ── Create Meeting Modal ───────────────────────────────────────────────────────
function CreateMeetingModal({ onClose, onCreated }: { onClose: () => void; onCreated: (m: Meeting) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("Title is required"); return; }
    setIsLoading(true);
    try {
      const { data } = await api.post<Meeting>("/meetings", { title: title.trim(), description: description.trim() || undefined });
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err));
      setIsLoading(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: "1rem" }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="animate-fade-up" style={{ background: "rgba(18, 12, 36, 0.98)", border: "1px solid rgba(107,70,255,0.25)", borderRadius: "20px", padding: "2rem", width: "100%", maxWidth: "420px", boxShadow: "0 20px 80px rgba(0,0,0,0.6)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem" }}>
          <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1.1rem", color: "var(--text-primary)", margin: 0 }}>New Meeting</h3>
          <button onClick={onClose} style={{ background: "rgba(255,255,255,0.06)", border: "none", borderRadius: "8px", width: "32px", height: "32px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}><X size={16} /></button>
        </div>
        {error && <div style={{ background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.25)", borderRadius: "10px", padding: "0.65rem 1rem", color: "#FCA5A5", fontSize: "0.82rem", marginBottom: "1rem" }}>{error}</div>}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
          <input type="text" placeholder="Meeting title *" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus style={{ width: "100%", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(107,70,255,0.2)", borderRadius: "10px", padding: "0.75rem 1rem", color: "var(--text-primary)", fontSize: "0.9rem", outline: "none" }} />
          <textarea placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} style={{ width: "100%", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(107,70,255,0.2)", borderRadius: "10px", padding: "0.75rem 1rem", color: "var(--text-primary)", fontSize: "0.9rem", outline: "none", resize: "vertical", fontFamily: "Inter, sans-serif" }} />
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <button type="button" onClick={onClose} style={{ flex: 1, padding: "0.7rem", borderRadius: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-secondary)", fontWeight: 500, cursor: "pointer" }}>Cancel</button>
            <button type="submit" disabled={isLoading} style={{ flex: 2, padding: "0.7rem", borderRadius: "10px", background: "linear-gradient(135deg, #6B46FF, #9333EA)", border: "none", color: "white", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, cursor: isLoading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", opacity: isLoading ? 0.7 : 1 }}>
              {isLoading ? <Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> : <Plus size={15} />}
              {isLoading ? "Creating…" : "Create"}
            </button>
          </div>
        </form>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// ── Main Meetings Page ─────────────────────────────────────────────────────────
export default function MeetingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const { data: meetings = [], isLoading, refetch } = useQuery<Meeting[]>({
    queryKey: ["meetings"],
    queryFn: async () => {
      const { data } = await api.get<Meeting[]>("/meetings", { params: { limit: 100 } });
      return data;
    },
    refetchInterval: 10000, // Poll every 10s for status updates
  });

  const filtered = meetings.filter((m) => {
    const matchStatus = !statusFilter || m.status === statusFilter ||
      (statusFilter === "completed" && ["completed","summary_ready","embedding_complete"].includes(m.status));
    const matchSearch = !searchTerm || m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.description || "").toLowerCase().includes(searchTerm.toLowerCase());
    return matchStatus && matchSearch;
  });

  const handleDelete = async (meetingId: number) => {
    if (!confirm("Delete this meeting? This cannot be undone.")) return;
    setDeletingId(meetingId);
    try {
      await api.delete(`/meetings/${meetingId}`);
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreated = (meeting: Meeting) => {
    queryClient.invalidateQueries({ queryKey: ["meetings"] });
    setShowCreate(false);
    router.push(`/meetings/${meeting.id}`);
  };

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
      {/* ── Top bar ─────────────────────────────────────────────────── */}
      <div className="animate-fade-up" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.75rem", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: "1.6rem", color: "var(--text-primary)", margin: 0, letterSpacing: "-0.03em" }}>
            Meetings
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: "0.25rem 0 0" }}>
            {meetings.length} total · {filtered.length} shown
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <button onClick={() => refetch()} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(107,70,255,0.15)", borderRadius: "10px", width: "38px", height: "38px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--text-muted)" }} title="Refresh">
            <RefreshCw size={15} />
          </button>
          <button
            onClick={() => setShowCreate(true)}
            style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.6rem 1.1rem", background: "linear-gradient(135deg, #6B46FF, #9333EA)", border: "none", borderRadius: "11px", color: "white", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: "0.875rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(107,70,255,0.35)" }}
          >
            <Plus size={15} /> New Meeting
          </button>
        </div>
      </div>

      {/* ── Filters ─────────────────────────────────────────────────── */}
      <div className="animate-fade-up delay-100" style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
        {/* Search */}
        <div style={{ position: "relative", flex: "1", minWidth: "200px" }}>
          <Search size={14} style={{ position: "absolute", left: "0.875rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
          <input
            type="text"
            placeholder="Search meetings…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ width: "100%", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(107,70,255,0.15)", borderRadius: "10px", padding: "0.6rem 1rem 0.6rem 2.25rem", color: "var(--text-primary)", fontSize: "0.875rem", outline: "none" }}
          />
        </div>
        {/* Status filter */}
        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setStatusFilter(f.value)}
              style={{
                padding: "0.5rem 0.9rem",
                borderRadius: "999px",
                border: statusFilter === f.value ? "1px solid rgba(107,70,255,0.5)" : "1px solid rgba(107,70,255,0.15)",
                background: statusFilter === f.value ? "rgba(107,70,255,0.2)" : "rgba(255,255,255,0.04)",
                color: statusFilter === f.value ? "var(--color-brand-light)" : "var(--text-secondary)",
                fontSize: "0.8rem",
                fontWeight: statusFilter === f.value ? 600 : 400,
                cursor: "pointer",
                transition: "all 150ms ease",
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────── */}
      {isLoading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
          <Loader2 size={28} color="#6B46FF" style={{ animation: "spin 0.8s linear infinite" }} />
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "5rem 2rem" }}>
          <div style={{ width: "60px", height: "60px", borderRadius: "18px", background: "rgba(107,70,255,0.1)", border: "1px solid rgba(107,70,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem" }}>
            <Video size={26} color="#6B46FF" />
          </div>
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, color: "var(--text-primary)", fontSize: "1rem", margin: "0 0 0.4rem" }}>
            {searchTerm || statusFilter ? "No meetings match your filter" : "No meetings yet"}
          </p>
          <p style={{ color: "var(--text-muted)", fontSize: "0.875rem", margin: "0 0 1.5rem" }}>
            {searchTerm || statusFilter ? "Try adjusting your search or filter" : "Create your first meeting to get started"}
          </p>
          {!searchTerm && !statusFilter && (
            <button onClick={() => setShowCreate(true)} style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", padding: "0.65rem 1.25rem", background: "linear-gradient(135deg, #6B46FF, #9333EA)", border: "none", borderRadius: "10px", color: "white", fontWeight: 600, fontSize: "0.875rem", cursor: "pointer" }}>
              <Plus size={15} /> Create Meeting
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
          {filtered.map((meeting, i) => (
            <div
              key={meeting.id}
              className={`animate-fade-up`}
              style={{
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(107,70,255,0.1)",
                borderRadius: "14px",
                padding: "1.1rem 1.25rem",
                display: "flex",
                alignItems: "center",
                gap: "1rem",
                cursor: "pointer",
                transition: "all 150ms ease",
                animationDelay: `${i * 40}ms`,
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "rgba(107,70,255,0.06)"; (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(107,70,255,0.2)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "rgba(255,255,255,0.03)"; (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(107,70,255,0.1)"; }}
              onClick={() => router.push(`/meetings/${meeting.id}`)}
            >
              {/* Icon */}
              <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(107,70,255,0.12)", border: "1px solid rgba(107,70,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Video size={18} color="#A78BFA" />
              </div>

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.2rem" }}>
                  <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: "0.9rem", color: "var(--text-primary)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {meeting.title}
                  </p>
                  {getStatusBadge(meeting.status)}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  {meeting.description && (
                    <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "300px" }}>{meeting.description}</p>
                  )}
                  <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.3rem", flexShrink: 0 }}>
                    <Calendar size={11} />{new Date(meeting.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                  {meeting.file_size && <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", flexShrink: 0 }}>{formatFileSize(meeting.file_size)}</span>}
                </div>
                {/* Progress bar */}
                {meeting.progress > 0 && meeting.progress < 100 && (
                  <div style={{ marginTop: "0.5rem", height: "3px", background: "rgba(107,70,255,0.15)", borderRadius: "2px", maxWidth: "200px" }}>
                    <div style={{ height: "100%", width: `${meeting.progress}%`, background: "linear-gradient(90deg, #6B46FF, #9333EA)", borderRadius: "2px", transition: "width 300ms ease" }} />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: "flex", gap: "0.5rem", flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                {!meeting.file_size && (
                  <button
                    onClick={() => router.push(`/meetings/${meeting.id}`)}
                    style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.45rem 0.8rem", background: "rgba(107,70,255,0.15)", border: "1px solid rgba(107,70,255,0.3)", borderRadius: "8px", color: "var(--color-brand-light)", fontSize: "0.78rem", fontWeight: 600, cursor: "pointer" }}
                    title="Upload file"
                  >
                    <Upload size={13} /> Upload
                  </button>
                )}
                <button
                  onClick={() => handleDelete(meeting.id)}
                  disabled={deletingId === meeting.id}
                  style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)", borderRadius: "8px", width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center", cursor: deletingId === meeting.id ? "not-allowed" : "pointer", color: "#F87171", opacity: deletingId === meeting.id ? 0.5 : 1 }}
                  title="Delete"
                >
                  {deletingId === meeting.id ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> : <Trash2 size={13} />}
                </button>
                <div style={{ display: "flex", alignItems: "center", color: "var(--text-muted)" }}>
                  <ChevronRight size={16} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && <CreateMeetingModal onClose={() => setShowCreate(false)} onCreated={handleCreated} />}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
