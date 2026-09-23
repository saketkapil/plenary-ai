"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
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
import { useProcessingProgress } from "@/hooks/useProcessingProgress";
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
  Check,
  CheckCircle2,
  Circle,
  Filter,
  ArrowRight,
  Cpu,
  Trash2,
} from "lucide-react";
import { MeetingStatusBadge } from "@/components/ui/badge-variants";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion, AnimatePresence } from "motion/react";
import { DeleteMeetingModal } from "@/components/meetings/DeleteMeetingModal";

const EMPTY_ARRAY: any[] = [];

function formatTime(seconds?: number | null) {
  if (seconds === undefined || seconds === null) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function getSpeakerBadgeStyle(speaker?: string | null) {
  const name = speaker?.trim() || "Speaker 1";
  if (name.includes("1"))
    return { bg: "bg-amber-500/15", color: "text-amber-500", border: "border-amber-500/30" };
  if (name.includes("2"))
    return { bg: "bg-emerald-500/15", color: "text-emerald-400", border: "border-emerald-500/30" };
  if (name.includes("3"))
    return { bg: "bg-blue-500/15", color: "text-blue-400", border: "border-blue-500/30" };
  if (name.includes("4"))
    return { bg: "bg-orange-500/15", color: "text-orange-400", border: "border-orange-500/30" };
  return { bg: "bg-rose-500/15", color: "text-rose-400", border: "border-rose-500/30" };
}

function cleanMarkdownText(str?: string | null): string {
  if (!str) return "";
  let clean = str.trim();
  // Strip bold/italic markdown formatting: **text**, __text__, *text*, _text_
  clean = clean.replace(/\*\*([^*]+)\*\*/g, "$1");
  clean = clean.replace(/__([^_]+)__/g, "$1");
  clean = clean.replace(/\*([^*]+)\*/g, "$1");
  clean = clean.replace(/_([^_]+)_/g, "$1");
  // Strip stray markdown asterisks and underscores
  clean = clean.replace(/\*\*/g, "").replace(/__/g, "");
  clean = clean.replace(/`/g, "");
  // Strip leading/trailing surrounding quotes e.g. "Action text" -> Action text
  clean = clean.replace(/^["'`“](.*)["'`”]$/, "$1").trim();
  return clean;
}

function capitalizeFirstLetter(str?: string | null): string {
  if (!str) return "";
  const cleaned = cleanMarkdownText(str);
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function toTitleCase(str?: string | null): string {
  if (!str) return "";
  return cleanMarkdownText(str)
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
    .replace(/\bAnd\b/g, "&");
}

interface ParsedSummarySection {
  title: string;
  type: "overview" | "decisions" | "risks" | "next_steps" | "topics" | "general";
  content: string;
  items?: string[];
}

function splitIntoBulletPoints(text?: string | null): string[] {
  if (!text || !text.trim()) return [];
  const clean = text.trim();

  // 1. If lines already have bullets or numbering
  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.some((l) => /^[-*•\d+.]\s*/.test(l))) {
    return lines
      .map((l) => capitalizeFirstLetter(l.replace(/^[-*•\d+.]\s*/, "").trim()))
      .filter((l) => l.length > 2);
  }

  // 2. If separated by semicolons (;)
  if (clean.includes(";")) {
    return clean
      .split(/;\s*/)
      .map((s) => capitalizeFirstLetter(s.trim().replace(/\.$/, "")))
      .filter((s) => s.length > 2);
  }

  // 3. If separated by periods between capitalized sentences
  const sentenceSplits = clean
    .split(/\.\s+(?=[A-Z])/)
    .map((s) => capitalizeFirstLetter(s.trim().replace(/\.$/, "")))
    .filter((s) => s.length > 2);
  if (sentenceSplits.length > 1) {
    return sentenceSplits;
  }

  // 4. If comma-separated list of points (e.g., "adopt ..., standardize ..., add ...")
  if (clean.includes(", and ") || clean.includes(", & ") || clean.includes(", ")) {
    const listSplits = clean
      .replace(/,\s*(?:and|&)\s+/gi, " |SPLIT| ")
      .replace(/;\s*/g, " |SPLIT| ")
      .replace(
        /,\s*(?=(?:adopt|standardize|add|implement|redesign|ensure|use|create|update|approve|set|include|maintain|review|verify|confirm|attend|deliver|develop|deploy|fix|modify|schedule|prepare|publish|enable|disable|establish|track|provide|keep|format|align|resolve|document)\b)/gi,
        " |SPLIT| "
      )
      .split(/\s*\|SPLIT\|\s*/)
      .map((s) => capitalizeFirstLetter(s.trim().replace(/\.$/, "")))
      .filter((s) => s.length > 2);

    if (listSplits.length > 1) {
      return listSplits;
    }
  }

  return [capitalizeFirstLetter(clean.replace(/\.$/, ""))];
}

function parseExecutiveSummary(rawText: string): ParsedSummarySection[] {
  if (!rawText || !rawText.trim()) return [];
  // Clean raw HTML breaks, carriage returns, and markdown artifacts
  const cleanText = rawText
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/&nbsp;/gi, " ")
    .trim();

  // Helper to extract clean points from table rows or bullets
  const extractPointsFromLines = (lines: string[]): string[] => {
    const points: string[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      // Skip markdown table dividers like |---|---|
      if (/^\|?\s*[-:]+\s*\|/.test(trimmed)) continue;
      // Skip table header rows if generic
      if (/^\|\s*#\s*\|\s*Decision/i.test(trimmed) || /^\|\s*#\s*\|\s*Item/i.test(trimmed)) continue;

      // If line is a markdown table row with pipes
      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        const cells = trimmed
          .split("|")
          .map((c) => c.trim())
          .filter(Boolean);
        // If row has index and description: e.g. ["1", "Monetary values...", "Rationale..."]
        if (cells.length >= 2 && /^\d+$/.test(cells[0])) {
          const itemText = cells.slice(1).join(" — ");
          if (itemText.length > 3) points.push(capitalizeFirstLetter(itemText));
        } else if (cells.length > 0) {
          const itemText = cells.join(" — ");
          if (itemText.length > 3) points.push(capitalizeFirstLetter(itemText));
        }
        continue;
      }

      // If standard bullet or numbered list
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ") || trimmed.startsWith("• ") || /^\d+\.\s/.test(trimmed)) {
        const point = trimmed.replace(/^[-*•\d+.]\s*/, "").replace(/[*_`]/g, "").trim();
        if (point.length > 2) points.push(capitalizeFirstLetter(point));
        continue;
      }

      // If plain line that looks like a point
      if (trimmed.length > 5 && !trimmed.startsWith("#")) {
        points.push(capitalizeFirstLetter(trimmed.replace(/[*_`]/g, "")));
      }
    }
    return points;
  };

  // Pattern 1: Check if markdown headers (### or ## or #) exist
  if (/(?:^|\n)#+\s+/.test(cleanText)) {
    const rawSections = cleanText.split(/(?=(?:^|\n)#+\s+)/g).filter(Boolean);
    const sections: ParsedSummarySection[] = [];
    for (const sec of rawSections) {
      const lines = sec.trim().split("\n");
      const rawHeader = lines[0].replace(/^#+\s*/, "").replace(/[*_#:]/g, "").trim();
      const header = toTitleCase(rawHeader);

      // Skip metadata banners e.g. "📋 Plenary Ai – Executive Meeting Summary"
      if (
        header.toLowerCase().includes("plenary ai") ||
        header.toLowerCase().includes("meeting summary") && lines.slice(1).some((l) => /date:|attendees:/i.test(l))
      ) {
        continue;
      }

      const bodyLines = lines.slice(1);
      // Filter out Date/Attendees metadata lines if present inside a section
      const contentLines = bodyLines.filter((l) => !/^(?:Date|Attendees|Time|Location):\s/i.test(l.trim()));
      const points = extractPointsFromLines(contentLines);
      const bodyText = capitalizeFirstLetter(contentLines.join("\n").replace(/[*_`]/g, "").trim());

      let type: ParsedSummarySection["type"] = "general";
      const hLow = header.toLowerCase();
      if (hLow.includes("decision") || hLow.includes("consensus")) type = "decisions";
      else if (hLow.includes("risk") || hLow.includes("blocker")) type = "risks";
      else if (hLow.includes("next step") || hLow.includes("action") || hLow.includes("deliverable")) type = "next_steps";
      else if (hLow.includes("overview") || hLow.includes("brief") || hLow.includes("summary")) type = "overview";
      else if (hLow.includes("topic") || hLow.includes("discussion")) type = "topics";

      const finalItems = points.length > 0 ? points : splitIntoBulletPoints(bodyText);

      if (header || bodyText) {
        sections.push({
          title: header || "Key Highlights",
          type,
          content: bodyText,
          items: finalItems.length > 0 ? finalItems : undefined,
        });
      }
    }
    if (sections.length > 0) return sections;
  }

  // Pattern 2: Continuous text with labels like "Key decisions:", "Critical risks:", "Immediate next steps:"
  const labelRegex = /(?:^|\n|\.\s+|;\s*)(Key decisions?|Decisions?|Consensus|Critical risks?|Strategic risks?|Risks?|Blockers?|Immediate next steps?|Next steps?|Action items?|Actions?|Executive overview|Overview|Key discussion topics?|Key topics?|Discussion points?):\s*/gi;
  const matches = Array.from(cleanText.matchAll(labelRegex));

  if (matches.length > 0) {
    const sections: ParsedSummarySection[] = [];

    // Optional introductory overview before the first section
    const firstMatch = matches[0];
    if (firstMatch.index !== undefined && firstMatch.index > 0) {
      const intro = cleanText.slice(0, firstMatch.index).trim();
      if (intro.length > 10 && !/^(?:Date|Attendees):\s/i.test(intro)) {
        sections.push({
          title: "Executive Overview",
          type: "overview",
          content: capitalizeFirstLetter(intro),
          items: splitIntoBulletPoints(intro),
        });
      }
    }

    for (let i = 0; i < matches.length; i++) {
      const match = matches[i];
      const rawLabel = match[1].trim();
      const startIndex = (match.index || 0) + match[0].length;
      const nextMatch = matches[i + 1];
      const endIndex = nextMatch && nextMatch.index !== undefined ? nextMatch.index : cleanText.length;
      const content = cleanText.slice(startIndex, endIndex).trim().replace(/\.$/, "");
      if (!content) continue;

      let type: ParsedSummarySection["type"] = "general";
      const lLow = rawLabel.toLowerCase();
      if (lLow.includes("decision") || lLow.includes("consensus")) type = "decisions";
      else if (lLow.includes("risk") || lLow.includes("blocker")) type = "risks";
      else if (lLow.includes("step") || lLow.includes("action")) type = "next_steps";
      else if (lLow.includes("overview") || lLow.includes("brief") || lLow.includes("summary")) type = "overview";
      else if (lLow.includes("topic") || lLow.includes("point")) type = "topics";

      const items = splitIntoBulletPoints(content);

      sections.push({
        title: toTitleCase(rawLabel),
        type,
        content: capitalizeFirstLetter(content),
        items: items.length > 0 ? items : undefined,
      });
    }

    if (sections.length > 0) return sections;
  }

  // Default: Return paragraphs as points if possible
  const fallbackPoints = splitIntoBulletPoints(cleanText);
  return [
    {
      title: "Executive Overview",
      type: "overview",
      content: capitalizeFirstLetter(cleanText),
      items: fallbackPoints.length > 1 ? fallbackPoints : undefined,
    },
  ];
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
  | "ocr";

// ── Modern Terminal Logs Console Component ─────────────────────────────────
function ProcessingLogs({ meetingId }: { meetingId: number }) {
  const { data: logs = [] } = useQuery<ProcessingLogItem[]>({
    queryKey: ["meeting-logs", meetingId],
    queryFn: () => meetingWorkspaceService.getProcessingLogs(meetingId),
    refetchInterval: 2500,
  });

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden shadow-xl backdrop-blur-xl">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)] bg-[var(--bg-input)]/70">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 -ml-4" />
          </div>
          <span className="text-xs font-bold text-[var(--text-primary)] font-mono tracking-tight">
            AI Execution Stream
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-300">
            {logs.length} Events
          </span>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="p-4 max-h-[320px] overflow-y-auto font-mono text-[11px] space-y-2 bg-[#0c0d12] text-slate-300 shadow-inner scrollbar-thin"
      >
        {logs.length > 0 ? (
          logs.map((log) => {
            const timeStr = new Date(log.created_at).toLocaleTimeString();
            const isError = log.log_level === "ERROR";
            const isWarning = log.log_level === "WARNING";
            const color = isError
              ? "text-rose-400 bg-rose-950/40 border-rose-800/50"
              : isWarning
              ? "text-amber-300 bg-amber-950/40 border-amber-800/50"
              : "text-emerald-400 bg-emerald-950/40 border-emerald-800/50";

            return (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15 }}
                className="flex items-start gap-2.5 leading-relaxed hover:bg-white/[0.03] p-1 rounded transition-colors"
              >
                <span className="text-slate-500 select-none text-[10px] pt-0.5">{timeStr}</span>
                <span className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${color}`}>
                  {log.stage}
                </span>
                <span className="text-slate-200 flex-1 break-words">{log.message}</span>
              </motion.div>
            );
          })
        ) : (
          <div className="text-slate-500 text-center py-8 flex flex-col items-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-amber-500/60" />
            <span>Connecting to live pipeline worker events...</span>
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
    } catch (err) {
      setError(getErrorMessage(err));
      setUploading(false);
      setUploadStage("idle");
    }
  };

  return (
    <BlurFade delay={0.05} inView={false}>
      <div className="max-w-2xl mx-auto my-8 p-6 sm:p-10 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-xl shadow-2xl">
        <div className="text-center mb-6">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 mb-3 shadow-[0_0_20px_rgba(217,119,6,0.15)]">
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="text-2xl font-bold font-serif text-[var(--text-primary)]">Upload Meeting Recording</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Provide audio or video for <strong className="text-amber-700 dark:text-amber-400 font-semibold">{meeting.title}</strong>
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-500 dark:text-rose-300">
            {error}
          </div>
        )}

        <div
          onClick={() => !uploading && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (uploading) return;
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-all mb-5 ${
            uploading
              ? "opacity-60 cursor-not-allowed border-amber-500/40 bg-amber-500/5"
              : file
              ? "border-amber-500/60 bg-amber-500/10 cursor-pointer"
              : "border-[var(--border-color)] bg-[var(--bg-input)] hover:border-amber-500/40 hover:bg-amber-500/5 cursor-pointer"
          }`}
        >
          <Upload className={`h-8 w-8 mb-2 ${file ? "text-amber-600 dark:text-amber-400" : "text-[var(--text-muted)]"}`} />
          {file ? (
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{file.name}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 font-mono">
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
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>

        {uploading && (
          <div className="space-y-2 mb-5 p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/5 shadow-inner">
            <div className="flex justify-between items-center text-xs font-semibold">
              <span className="text-[var(--text-primary)] flex items-center gap-1.5 truncate max-w-[280px]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500 flex-shrink-0" />
                {uploadStage === "server_processing" || progress >= 100
                  ? "Upload Complete • Initiating AI Pipeline..."
                  : `Uploading (${(loadedBytes / (1024 * 1024)).toFixed(1)} MB / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB)...`}
              </span>
              <span className="text-amber-700 dark:text-amber-400 font-bold font-mono text-sm">{progress}%</span>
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
                {totalBytes > 0 ? `${((loadedBytes / totalBytes) * 100).toFixed(0)}% uploaded` : "Streaming file..."}
              </span>
              <span>
                {uploadStage === "server_processing" || progress >= 100
                  ? "Queuing Whisper AI & Diarization"
                  : "Streaming to cloud storage"}
              </span>
            </div>
          </div>
        )}

        <Button
          onClick={handleUpload}
          disabled={!file || uploading}
          className="w-full bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold py-2.5 gap-2 shadow-lg shadow-red-950/40 cursor-pointer active:scale-[0.98]"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
              {uploadStage === "server_processing" || progress >= 100
                ? "Initiating AI Pipeline..."
                : `Uploading File (${progress}%)...`}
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

// ── Full-Width Executive AI Processing Cockpit Screen ─────────────────────────
function MeetingProcessingScreen({
  meeting,
  onRetry,
  retrying,
}: {
  meeting: MeetingDetail;
  onRetry: () => void;
  retrying: boolean;
}) {
  const queryClient = useQueryClient();
  const isTerminal = ["completed", "summary_ready", "embedding_complete", "failed"].includes(meeting.status);
  const { progressData } = useProcessingProgress(meeting.id, !isTerminal);
  const [popupDismissed, setPopupDismissed] = useState(false);

  // Poll worker status every 2 seconds while actively processing
  const { data: workerStatus } = useQuery({
    queryKey: ["worker-status"],
    queryFn: () => meetingWorkspaceService.getWorkerStatus(),
    refetchInterval: isTerminal ? false : 2000,
  });

  // Continuously invalidate & poll meeting details every 1.5s while processing
  useEffect(() => {
    if (isTerminal) return;
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ["meeting", meeting.id] });
    }, 1500);
    return () => clearInterval(interval);
  }, [meeting.id, isTerminal, queryClient]);

  // Auto-invalidate query when WebSocket progress or completion event fires
  useEffect(() => {
    if (progressData) {
      if (progressData.event === "COMPLETED" || progressData.progress >= 100) {
        queryClient.invalidateQueries({ queryKey: ["meeting", meeting.id] });
      }
    }
  }, [progressData, meeting.id, queryClient]);

  const isFailed = meeting.status === "failed";
  const isQueued = meeting.status === "queued" || meeting.status === "uploaded";
  
  // GPU is active if the backend worker heartbeat is positive OR we have active progress > 0 OR status is actively processing
  const isGpuActive =
    workerStatus?.gpu_worker_active === true ||
    (progressData?.progress !== undefined && progressData.progress > 0) ||
    (!isQueued && meeting.status === "processing");

  const rawProgress = progressData?.progress !== undefined ? progressData.progress : (meeting.progress || 0);
  const progressPercent = isFailed
    ? 100
    : !isGpuActive && isQueued
    ? 0
    : Math.min(100, Math.max(rawProgress, 12));

  // Determine active stage label
  const getStageDescription = () => {
    if (isFailed) return "An issue occurred during pipeline execution. Review details or trigger a re-run.";
    if (!isGpuActive && isQueued) {
      return "AI processing is powered by your local GPU worker which is currently offline. Your meeting is safely queued and will automatically process once the GPU is turned on.";
    }
    if (progressPercent >= 90) return "Synthesizing multi-agent summary, executive action items, key decisions, and pgvector embeddings.";
    if (progressPercent >= 65) return "Performing neural speaker diarization with Pyannote 3.1 & aligning multi-speaker audio segments.";
    if (progressPercent >= 30) return "Running speech recognition with Faster-Whisper Large-v3 on GPU.";
    if (progressPercent >= 15) return "Preprocessing audio waveform, normalizing channels, and extracting presentation video frames.";
    return "Ingesting media stream and establishing high-priority GPU worker pipeline...";
  };

  const currentStageTitle = () => {
    if (isFailed) return "Pipeline Execution Failed";
    if (!isGpuActive && isQueued) return "Queued • Awaiting Local GPU";
    if (progressPercent >= 90) return "Multi-Agent Synthesis & Vector Indexing";
    if (progressPercent >= 65) return "Pyannote Speaker Diarization";
    if (progressPercent >= 30) return "Whisper ASR Speech Recognition";
    if (progressPercent >= 15) return "Audio & Video Preprocessing";
    return "Worker Initialization";
  };

  const stages = [
    {
      step: 1,
      name: "Audio Ingestion & Preprocessing",
      desc: "Soundfile 16kHz resample & audio channel normalization",
      done: progressPercent >= 25,
      active: isGpuActive && progressPercent < 25 && !isFailed,
      queued: !isGpuActive && isQueued && !isFailed,
      icon: FileAudio,
    },
    {
      step: 2,
      name: "Whisper Speech Recognition",
      desc: "Faster-Whisper Large-v3 automated speech-to-text",
      done: progressPercent >= 60,
      active: isGpuActive && progressPercent >= 25 && progressPercent < 60 && !isFailed,
      queued: false,
      icon: Sparkles,
    },
    {
      step: 3,
      name: "Speaker Diarization (Pyannote)",
      desc: "Neural voice clustering & speaker turn segmentation",
      done: progressPercent >= 80,
      active: isGpuActive && progressPercent >= 60 && progressPercent < 80 && !isFailed,
      queued: false,
      icon: Users,
    },
    {
      step: 4,
      name: "Visual OCR Frame Capture",
      desc: "EasyOCR extraction of on-screen presentation text",
      done: progressPercent >= 88,
      active: isGpuActive && progressPercent >= 80 && progressPercent < 88 && !isFailed,
      queued: false,
      icon: ImageIcon,
    },
    {
      step: 5,
      name: "Multi-Agent Intelligence Synthesis",
      desc: "Groq LLM executive brief, decisions & action items",
      done: progressPercent >= 95,
      active: isGpuActive && progressPercent >= 88 && progressPercent < 95 && !isFailed,
      queued: false,
      icon: MessageSquare,
    },
    {
      step: 6,
      name: "Semantic Vector Embeddings",
      desc: "Sentence-transformers indexing for interactive chat & search",
      done: progressPercent >= 100,
      active: isGpuActive && progressPercent >= 95 && !isFailed,
      queued: false,
      icon: Scale,
    },
  ];

  return (
    <div className="w-full space-y-6 pt-1 pb-12">
      {/* ── Local GPU Offline Modal Popup Dialog ──────── */}
      <AnimatePresence>
        {workerStatus !== undefined && !isGpuActive && !isFailed && !popupDismissed && isQueued && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative w-full max-w-lg rounded-2xl border border-amber-500/30 bg-[var(--bg-card)] p-6 sm:p-7 shadow-2xl space-y-5 overflow-hidden"
            >
              {/* Ambient Accent Line */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-[#b91c1c] to-amber-600" />

              {/* Close Button */}
              <button
                onClick={() => setPopupDismissed(true)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Header with Icon */}
              <div className="flex items-start gap-4 pr-6">
                <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center flex-shrink-0 text-amber-600 dark:text-amber-400">
                  <Cpu className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                    GPU Offline • Meeting Queued
                  </span>
                  <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">
                    Local GPU Worker Offline
                  </h3>
                </div>
              </div>

              {/* Body Message */}
              <div className="p-4 rounded-xl bg-[var(--bg-input)]/80 border border-[var(--border-color)] space-y-2">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Processing is done on your local GPU which is currently <span className="font-bold text-amber-700 dark:text-amber-400">offline</span>.
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Please wait — your meeting is queued and will be processed automatically when the GPU is turned on.
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  We are trying to process your meeting — as soon as the GPU worker comes online, it will pick this up automatically.
                </p>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] font-mono">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  <span>Waiting for GPU worker...</span>
                </div>
                <Button
                  onClick={() => setPopupDismissed(true)}
                  className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-md"
                >
                  Got It
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Top Full-Width Hero: Live AI Processing Cockpit Header ──────── */}
      <BlurFade delay={0.02} inView={false}>
        <div className="p-6 sm:p-7 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-xl shadow-xl space-y-5">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400">
                  MEETING #{meeting.id}
                </span>
                <span className="text-xs text-[var(--text-muted)]">•</span>
                <span className="text-xs text-[var(--text-secondary)] font-medium">
                  {new Date(meeting.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                <span className="text-xs text-[var(--text-muted)]">•</span>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 font-mono">
                  {currentStageTitle()}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)] tracking-tight">
                {meeting.title}
              </h1>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                {getStageDescription()}
              </p>
            </div>

            {/* Right Status Actions & Live Equalizer */}
            <div className="flex flex-row md:flex-col items-start md:items-end gap-3 flex-shrink-0">
              <div className="flex items-center gap-3">
                {!isFailed && isGpuActive && (
                  <div className="flex items-end gap-1 h-8 p-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)]">
                    <span className="w-1 bg-amber-500 rounded-full animate-[bounce_0.8s_ease-in-out_infinite] h-3" />
                    <span className="w-1 bg-amber-500 rounded-full animate-[bounce_1.1s_ease-in-out_infinite] h-6" />
                    <span className="w-1 bg-[#b91c1c] rounded-full animate-[bounce_0.7s_ease-in-out_infinite] h-4" />
                    <span className="w-1 bg-amber-500 rounded-full animate-[bounce_0.9s_ease-in-out_infinite] h-7" />
                    <span className="w-1 bg-amber-500 rounded-full animate-[bounce_1.2s_ease-in-out_infinite] h-5" />
                  </div>
                )}
                {!isFailed && !isGpuActive && (
                  <div className="flex items-end gap-1 h-8 p-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] opacity-40">
                    <span className="w-1 bg-slate-400 rounded-full h-2" />
                    <span className="w-1 bg-slate-400 rounded-full h-2" />
                    <span className="w-1 bg-slate-400 rounded-full h-2" />
                    <span className="w-1 bg-slate-400 rounded-full h-2" />
                    <span className="w-1 bg-slate-400 rounded-full h-2" />
                  </div>
                )}

                {isFailed ? (
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-400 text-xs font-bold">
                    <AlertCircle className="w-4 h-4" /> Pipeline Alert
                  </span>
                ) : isGpuActive ? (
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-bold shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    <span>NVIDIA RTX 3050 GPU Active</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-500/10 border border-slate-500/30 text-slate-600 dark:text-slate-300 text-xs font-bold shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    <span>GPU Not Active</span>
                  </span>
                )}
              </div>

              {isFailed && (
                <Button
                  onClick={onRetry}
                  disabled={retrying}
                  variant="destructive"
                  className="gap-2 px-4 py-1.5 text-xs font-bold shadow-md cursor-pointer"
                >
                  {retrying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Retrying...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" /> Retry Pipeline
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>

          {/* ── Offline GPU Queued Status Banner (Inline) ──────── */}
          {!isGpuActive && !isFailed && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex-shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[var(--text-primary)] font-serif">
                    Processing is done on a local GPU • GPU is currently offline
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Your meeting is queued and will be processed automatically once the GPU worker is turned on.
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    We are trying to process your meeting — it will be picked up automatically when the GPU comes online.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 flex-shrink-0 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span>Queued for GPU</span>
              </span>
            </div>
          )}

          {/* Glowing Full-Width Progress Meter */}
          <div className="space-y-2 pt-1">
            <div className="flex justify-between items-center text-xs font-bold font-mono">
              <span className="text-[var(--text-secondary)]">Pipeline Execution Progress</span>
              <span className={isFailed ? "text-rose-500 font-bold" : !isGpuActive && isQueued ? "text-slate-500 dark:text-slate-400 text-xs font-bold" : "text-amber-700 dark:text-amber-400 text-sm font-extrabold"}>
                {isFailed ? "Failed" : !isGpuActive && isQueued ? "Queued (0%)" : `${progressPercent}%`}
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-800/80 overflow-hidden relative shadow-inner p-0.5 border border-white/5">
              <motion.div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFailed
                    ? "bg-rose-500"
                    : !isGpuActive && isQueued
                    ? "bg-slate-600/40"
                    : "bg-gradient-to-r from-amber-500 via-[#b91c1c] to-[#9b2c2c]"
                }`}
                initial={{ width: "0%" }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              />
              {!isFailed && isGpuActive && (
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-shimmer rounded-full pointer-events-none" />
              )}
            </div>
          </div>

          {/* Hardware & Parameter Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[var(--border-color)]">
            <div className="p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)]">
              <p className="text-[10px] text-[var(--text-muted)] font-medium">ASR Model</p>
              <p className="text-xs font-bold text-[var(--text-primary)] font-mono truncate">Whisper Large-v3</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)]">
              <p className="text-[10px] text-[var(--text-muted)] font-medium">Diarization Engine</p>
              <p className="text-xs font-bold text-[var(--text-primary)] font-mono truncate">Pyannote 3.1 Neural</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)]">
              <p className="text-[10px] text-[var(--text-muted)] font-medium">Hardware Node</p>
              <p className={`text-xs font-bold font-mono truncate ${isGpuActive ? "text-amber-700 dark:text-amber-400" : "text-[var(--text-muted)]"}`}>
                {isGpuActive ? "RTX 3050 (CUDA 12.9)" : "RTX 3050 (Offline)"}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)]">
              <p className="text-[10px] text-[var(--text-muted)] font-medium">Broker Queue</p>
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono truncate">Render Redis Cloud</p>
            </div>
          </div>
        </div>
      </BlurFade>

      {/* ── Autonomous Pipeline Execution Matrix (Horizontal Full-Width Layout) ── */}
      <BlurFade delay={0.04} inView={false}>
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-7 shadow-xl backdrop-blur-xl space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2.5">
              <div className={`w-2.5 h-2.5 rounded-full ${isGpuActive ? "bg-amber-500 animate-pulse" : "bg-slate-400"}`} />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] font-mono">
                Autonomous Pipeline Matrix
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-mono font-bold text-amber-700 dark:text-amber-400">
              6 Real-Time Stages
            </span>
          </div>

          {/* 6 Stages Grid Aligned Horizontally Across Full Width */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 items-stretch">
            {stages.map((stage) => {
              const Icon = stage.icon;
              return (
                <div
                  key={stage.step}
                  className={`p-4 rounded-xl border transition-all duration-300 flex flex-col justify-between space-y-3 min-h-[160px] relative overflow-hidden group ${
                    stage.done
                      ? "border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/15"
                      : stage.active
                      ? "border-amber-500/60 bg-amber-500/10 shadow-lg shadow-amber-500/10 ring-2 ring-amber-500/30"
                      : stage.queued
                      ? "border-amber-500/30 bg-amber-500/5"
                      : "border-[var(--border-color)] bg-[var(--bg-input)]/40 opacity-70"
                  }`}
                >
                  {/* Top Header of Card */}
                  <div className="flex items-center justify-between gap-1.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-all ${
                        stage.done
                          ? "bg-emerald-500/20 text-emerald-500 font-bold"
                          : stage.active
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold animate-pulse"
                          : stage.queued
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-[var(--border-color)] text-[var(--text-muted)]"
                      }`}
                    >
                      {stage.done ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : stage.active ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : stage.queued ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <span className="text-xs font-mono font-bold">{stage.step}</span>
                      )}
                    </div>

                    {stage.active && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-[9px] font-mono font-bold text-amber-700 dark:text-amber-300 animate-pulse">
                        LIVE
                      </span>
                    )}
                    {stage.queued && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/25 text-[9px] font-mono font-bold text-amber-700 dark:text-amber-400">
                        QUEUED
                      </span>
                    )}
                    {stage.done && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-[9px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        DONE
                      </span>
                    )}
                    {!stage.active && !stage.queued && !stage.done && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        STAGE {stage.step}
                      </span>
                    )}
                  </div>

                  {/* Stage Info */}
                  <div className="space-y-1.5 flex-1">
                    <h4
                      className={`text-xs font-bold leading-snug ${
                        stage.done
                          ? "text-emerald-600 dark:text-emerald-400"
                          : stage.active
                          ? "text-amber-700 dark:text-amber-300 font-extrabold"
                          : stage.queued
                          ? "text-amber-800 dark:text-amber-300 font-semibold"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {stage.name}
                    </h4>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed line-clamp-3">
                      {stage.desc}
                    </p>
                  </div>

                  {/* Active Indicator Line */}
                  <div className="pt-1">
                    {stage.active && (
                      <div className="h-1 w-full rounded-full bg-gradient-to-r from-amber-500 to-[#b91c1c] animate-pulse" />
                    )}
                    {stage.queued && (
                      <div className="h-1 w-full rounded-full bg-amber-500/30" />
                    )}
                    {stage.done && (
                      <div className="h-1 w-full rounded-full bg-emerald-500/40" />
                    )}
                    {!stage.active && !stage.queued && !stage.done && (
                      <div className="h-1 w-full rounded-full bg-[var(--border-color)]/30" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pipeline Diagnostics (if failed) */}
          {isFailed && meeting.error_message && (
            <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 space-y-1.5">
              <div className="flex items-center gap-1.5 text-rose-500 dark:text-rose-400 font-bold text-xs">
                <AlertCircle className="w-4 h-4" />
                <span>Error Diagnostics</span>
              </div>
              <p className="text-xs text-rose-600 dark:text-rose-300 font-mono break-words leading-relaxed bg-black/30 p-2.5 rounded-lg border border-rose-500/20">
                {meeting.error_message}
              </p>
            </div>
          )}
        </div>
      </BlurFade>
    </div>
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
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeletingMeeting, setIsDeletingMeeting] = useState(false);

  const handleDeleteMeeting = async () => {
    if (!meetingId) return;
    setIsDeletingMeeting(true);
    try {
      await api.delete(`/meetings/${meetingId}`);
      queryClient.setQueryData<any[]>(["meetings"], (old) =>
        old ? old.filter((m: any) => m.id !== meetingId) : []
      );
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      router.push("/meetings");
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setIsDeletingMeeting(false);
      setShowDeleteModal(false);
    }
  };

  const [selectedSpeaker, setSelectedSpeaker] = useState<string>("all");
  const [selectedSpeakerTab, setSelectedSpeakerTab] = useState<string>("all");
  const [speakerSearchQuery, setSpeakerSearchQuery] = useState("");

  // Intelligence state
  const [intelligenceData, setIntelligenceData] = useState<any>(null);
  const [intelligenceLoading, setIntelligenceLoading] = useState(false);
  const [intelligenceError, setIntelligenceError] = useState<string | null>(null);
  const [intelligenceProgress, setIntelligenceProgress] = useState(0);
  const [intelligenceStep, setIntelligenceStep] = useState(0);
  const [justSynthesized, setJustSynthesized] = useState(false);
  const intelligenceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Query meeting detail
  const { data: meeting, isLoading, error } = useQuery<MeetingDetail>({
    queryKey: ["meeting", meetingId],
    queryFn: () => meetingWorkspaceService.getMeetingDetail(meetingId),
    staleTime: 10_000,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status) return 1500;
      const isDone = ["completed", "summary_ready", "embedding_complete", "failed"].includes(status);
      return isDone ? false : 1500;
    },
  });

  const isComplete = meeting
    ? ["completed", "summary_ready", "embedding_complete"].includes(meeting.status)
    : false;

  // Query cached full intelligence from backend DB
  const { data: cachedIntelligence } = useQuery({
    queryKey: ["meeting-intelligence", meetingId],
    queryFn: () => meetingWorkspaceService.getIntelligenceCached(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

  // Automatically sync cached intelligence into component state
  useEffect(() => {
    if (cachedIntelligence && !intelligenceData) {
      setIntelligenceData(cachedIntelligence);
    }
  }, [cachedIntelligence, intelligenceData]);

  // Auto-generate full intelligence in background if not already cached/loaded
  useEffect(() => {
    if (isComplete && cachedIntelligence === null && !intelligenceData && !intelligenceLoading && !intelligenceError) {
      meetingWorkspaceService
        .getIntelligence(meetingId)
        .then((data) => {
          if (data) {
            setIntelligenceData(data);
            queryClient.invalidateQueries({ queryKey: ["meeting-intelligence", meetingId] });
            queryClient.invalidateQueries({ queryKey: ["meeting-summary", meetingId] });
            queryClient.invalidateQueries({ queryKey: ["meeting-actions", meetingId] });
            queryClient.invalidateQueries({ queryKey: ["meeting-decisions", meetingId] });
          }
        })
        .catch(() => {
          // Graceful fallback
        });
    }
  }, [isComplete, cachedIntelligence, intelligenceData, intelligenceLoading, intelligenceError, meetingId, queryClient]);

  // Query transcript segments
  const { data: transcriptSegments = EMPTY_ARRAY } = useQuery<TranscriptSegment[]>({
    queryKey: ["meeting-transcript", meetingId],
    queryFn: () => meetingWorkspaceService.getTranscript(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

  // Query summaries
  const { data: summaries = EMPTY_ARRAY } = useQuery<SummaryItem[]>({
    queryKey: ["meeting-summary", meetingId],
    queryFn: () => meetingWorkspaceService.getSummary(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

  // Query action items
  const { data: actionItems = EMPTY_ARRAY } = useQuery<ActionItem[]>({
    queryKey: ["meeting-actions", meetingId],
    queryFn: () => meetingWorkspaceService.getActionItems(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

  const [localActionItems, setLocalActionItems] = useState<ActionItem[]>([]);
  const [actionFilter, setActionFilter] = useState<"all" | "open" | "closed">("all");
  const [actionSearchQuery, setActionSearchQuery] = useState("");
  const [togglingActionId, setTogglingActionId] = useState<number | null>(null);

  // Timeline filters (hoisted to top level)
  const [timelineFilter, setTimelineFilter] = useState<string>("all");
  const [timelineSearchQuery, setTimelineSearchQuery] = useState<string>("");

  const handleToggleActionStatus = async (item: ActionItem) => {
    const currentStatus = (item.status || "open").toLowerCase();
    const isCurrentlyOpen = currentStatus === "open" || currentStatus === "in_progress";
    const newStatus = isCurrentlyOpen ? "done" : "open";

    setLocalActionItems((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, status: newStatus } : a))
    );

    if (item.id > 0) {
      setTogglingActionId(item.id);
      try {
        await meetingWorkspaceService.updateActionItem(meetingId, item.id, { status: newStatus });
        queryClient.invalidateQueries({ queryKey: ["meeting-actions", meetingId] });
      } catch (err) {
        console.error("Failed to update action item status:", err);
      } finally {
        setTogglingActionId(null);
      }
    }
  };

  // Query key decisions
  const { data: keyDecisions = EMPTY_ARRAY } = useQuery<KeyDecision[]>({
    queryKey: ["meeting-decisions", meetingId],
    queryFn: () => meetingWorkspaceService.getDecisions(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

  // Query OCR results
  const { data: ocrResults = EMPTY_ARRAY } = useQuery<any[]>({
    queryKey: ["meeting-ocr", meetingId],
    queryFn: () => meetingWorkspaceService.getOCR(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

  // Query Meeting Questions
  const { data: meetingQuestions = EMPTY_ARRAY } = useQuery<MeetingQuestionItem[]>({
    queryKey: ["meeting-questions", meetingId],
    queryFn: () => meetingWorkspaceService.getQuestions(meetingId),
    enabled: !!meeting && isComplete,
    staleTime: 60_000,
  });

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
    setIntelligenceError(null);
    setIntelligenceProgress(0);
    setIntelligenceStep(0);

    // ── Simulate progress while the real HTTP call runs ──────────────
    // Each stage advances progress over a realistic time window.
    // The timer is cleared (and progress jumped to 100) when the call finishes.
    const STAGES = [
      { label: "Loading transcript chunks…",     target: 12,  durationMs: 2_000  },
      { label: "Supervisor routing agents…",     target: 20,  durationMs: 3_000  },
      { label: "Summarizing meeting…",           target: 38,  durationMs: 18_000 },
      { label: "Extracting action items…",       target: 55,  durationMs: 18_000 },
      { label: "Identifying decisions…",         target: 70,  durationMs: 18_000 },
      { label: "Detecting risks & blockers…",    target: 85,  durationMs: 18_000 },
      { label: "Persisting results to database…",target: 95,  durationMs: 5_000  },
      { label: "Finalising intelligence…",       target: 99,  durationMs: 60_000 }, // cap at 99 until real completion
    ];

    let stageIdx = 0;
    let currentProgress = 0;

    const advanceProgress = () => {
      if (stageIdx >= STAGES.length) return;

      const stage = STAGES[stageIdx];
      const gap   = stage.target - currentProgress;
      const steps = Math.max(10, Math.floor(stage.durationMs / 150)); // ~150ms per tick
      const increment = gap / steps;

      let ticks = 0;
      const tick = () => {
        ticks++;
        currentProgress = Math.min(stage.target, currentProgress + increment);
        setIntelligenceProgress(Math.round(currentProgress));
        setIntelligenceStep(stageIdx);

        if (currentProgress >= stage.target) {
          stageIdx++;
          advanceProgress();
        }
      };

      intelligenceTimerRef.current = setInterval(() => {
        tick();
        if (currentProgress >= stage.target) {
          clearInterval(intelligenceTimerRef.current!);
        }
      }, 150);
    };

    advanceProgress();

    try {
      const res = await meetingWorkspaceService.getIntelligence(meetingId);

      // Stop the simulation and jump to 100 %
      if (intelligenceTimerRef.current) clearInterval(intelligenceTimerRef.current);
      setIntelligenceProgress(100);
      setIntelligenceStep(STAGES.length - 1);

      setJustSynthesized(true);
      setIntelligenceData(res);
      queryClient.invalidateQueries({ queryKey: ["meeting-intelligence", meetingId] });
      queryClient.invalidateQueries({ queryKey: ["meeting-summary",   meetingId] });
      queryClient.invalidateQueries({ queryKey: ["meeting-actions",   meetingId] });
      queryClient.invalidateQueries({ queryKey: ["meeting-decisions", meetingId] });
      queryClient.invalidateQueries({ queryKey: ["meeting", meetingId] });
    } catch (err) {
      if (intelligenceTimerRef.current) clearInterval(intelligenceTimerRef.current);
      setIntelligenceError(getErrorMessage(err));
    } finally {
      setIntelligenceLoading(false);
    }
  };

  // Derive full meeting summary text & parsed sections
  const activeSummaryText =
    intelligenceData?.summary?.detailed_summary ||
    summaries[0]?.summary ||
    summaries[0]?.content ||
    intelligenceData?.summary?.executive_summary ||
    intelligenceData?.summary?.executive_brief ||
    meeting?.description ||
    "";

  const parsedSummarySections = useMemo(
    () => (activeSummaryText ? parseExecutiveSummary(activeSummaryText) : []),
    [activeSummaryText]
  );

  // Synchronize localActionItems from actionItems query OR fallback to parsed summary sections
  useEffect(() => {
    if (actionItems && actionItems.length > 0) {
      setLocalActionItems(
        actionItems.map((a) => ({
          ...a,
          task: cleanMarkdownText(a.task || (a as any).description || ""),
          assignee: a.assignee ? cleanMarkdownText(a.assignee) : null,
        }))
      );
    } else {
      const nextStepsSec = parsedSummarySections.find((s) => s.type === "next_steps");
      const summaryPoints =
        nextStepsSec?.items && nextStepsSec.items.length > 0
          ? nextStepsSec.items
          : nextStepsSec?.content
          ? splitIntoBulletPoints(nextStepsSec.content)
          : [];
      const validPoints = summaryPoints
        .map((t) => t.replace(/^\|\s*/, "").replace(/\s*\|$/, "").trim())
        .filter(
          (t) =>
            t.length > 3 &&
            !t.toLowerCase().includes("none identified") &&
            !t.toLowerCase().includes("no action") &&
            !t.toLowerCase().includes("no next steps") &&
            !t.startsWith("---") &&
            !/^(?:action|task|item|owner|deadline)\s*\|/i.test(t) &&
            !/\|(?:\s*owner|\s*deadline|\s*status)/i.test(t)
        );
      if (validPoints.length > 0) {
        setLocalActionItems(
          validPoints.map((text, idx) => ({
            id: -(idx + 1),
            meeting_id: meetingId,
            task: capitalizeFirstLetter(text),
            assignee: null,
            status: "open",
            deadline: null,
            created_at: new Date().toISOString(),
          }))
        );
      } else {
        setLocalActionItems([]);
      }
    }
  }, [meetingId, actionItems, parsedSummarySections]);

  // Derive Risks from intelligenceData OR parsed summary sections
  const activeRisks = (() => {
    if (intelligenceData?.risks?.risks && intelligenceData.risks.risks.length > 0) {
      return intelligenceData.risks.risks.map((r: any) => ({
        ...r,
        risk: capitalizeFirstLetter(r.risk || r.description || ""),
        description: r.description ? capitalizeFirstLetter(r.description) : undefined,
      }));
    }
    const riskSec = parsedSummarySections.find((s) => s.type === "risks");
    if (riskSec) {
      const points =
        riskSec.items && riskSec.items.length > 0
          ? riskSec.items
          : riskSec.content
          ? splitIntoBulletPoints(riskSec.content)
          : [];
      const validPoints = points.filter(
        (item) => !item.toLowerCase().includes("none identified") && !item.toLowerCase().includes("no risk")
      );
      if (validPoints.length > 0) {
        return validPoints.map((item) => ({
          risk: capitalizeFirstLetter(item),
          severity:
            item.toLowerCase().includes("compliance") ||
            item.toLowerCase().includes("unlicensed") ||
            item.toLowerCase().includes("mislead") ||
            item.toLowerCase().includes("critical")
              ? "high"
              : "medium",
          mitigation: null,
        }));
      }
    }
    return [];
  })();

  // Derive Decisions from parsed summary sections OR keyDecisions table
  const displayDecisions = (() => {
    const summaryDecSec = parsedSummarySections.find((s) => s.type === "decisions");
    const summaryPoints =
      summaryDecSec?.items && summaryDecSec.items.length > 0
        ? summaryDecSec.items
        : summaryDecSec?.content
        ? splitIntoBulletPoints(summaryDecSec.content)
        : [];

    const validSummaryPoints = summaryPoints.filter(
      (t) =>
        !t.toLowerCase().includes("none identified") &&
        !t.toLowerCase().includes("no decisions") &&
        !t.toLowerCase().includes("no consensus")
    );

    if (validSummaryPoints.length > 0) {
      return validSummaryPoints.map((text, i) => {
        const cleanText = capitalizeFirstLetter(text);
        const match = keyDecisions.find((kd) =>
          cleanMarkdownText(kd.decision || kd.description || "")
            .toLowerCase()
            .includes(cleanText.toLowerCase().slice(0, 20))
        );
        return {
          id: match?.id || i + 1,
          decision: cleanText,
          description: match?.description ? cleanMarkdownText(match.description) : null,
          speaker: match?.speaker ? cleanMarkdownText(match.speaker) : null,
          timestamp: match?.timestamp || null,
        };
      });
    }

    if (keyDecisions.length > 0) {
      return keyDecisions
        .map((kd) => ({
          id: kd.id,
          decision: capitalizeFirstLetter(kd.decision || kd.description || ""),
          description: kd.description ? cleanMarkdownText(kd.description) : null,
          speaker: kd.speaker ? cleanMarkdownText(kd.speaker) : null,
          timestamp: kd.timestamp || null,
        }))
        .filter((kd) => kd.decision && !kd.decision.toLowerCase().includes("none identified"));
    }

    return [];
  })();

  // ── Derive Chronological Timeline Events ──
  const activeTimelineEvents = (() => {
    const events: Array<{
      id: string | number;
      timestamp: number;
      title: string;
      description?: string;
      event_type: "key_moment" | "topic_transition" | "decision" | "action_assigned" | "risk_raised" | "slide_detected";
      speaker?: string | null;
      badge: string;
      color: "amber" | "emerald" | "blue" | "rose" | "purple";
    }> = [];

    const seenKeys = new Set<string>();

    const addEvent = (
      timestamp: number,
      title: string,
      description: string | undefined,
      event_type: "key_moment" | "topic_transition" | "decision" | "action_assigned" | "risk_raised" | "slide_detected",
      speaker: string | null | undefined,
      badge: string,
      color: "amber" | "emerald" | "blue" | "rose" | "purple"
    ) => {
      const rounded = Math.round(timestamp);
      const key = `${event_type}-${rounded}-${(title || "").slice(0, 20).toLowerCase()}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      events.push({
        id: `${key}-${events.length}`,
        timestamp: Math.max(0, timestamp),
        title: capitalizeFirstLetter(title),
        description: description ? capitalizeFirstLetter(description) : undefined,
        event_type,
        speaker,
        badge,
        color,
      });
    };

    // 1. If intelligence result has timeline events, include them
    if (intelligenceData?.timeline?.events && intelligenceData.timeline.events.length > 0) {
      for (const ev of intelligenceData.timeline.events) {
        const t = typeof ev.timestamp === "number" ? ev.timestamp : parseFloat(ev.timestamp) || 0;
        let c: "amber" | "emerald" | "blue" | "rose" | "purple" = "blue";
        let b = "Topic";
        if (ev.event_type === "decision") {
          c = "amber";
          b = "Decision";
        } else if (ev.event_type === "action_assigned") {
          c = "emerald";
          b = "Action";
        } else if (ev.event_type === "risk_raised") {
          c = "rose";
          b = "Risk";
        } else if (ev.event_type === "slide_detected") {
          c = "purple";
          b = "Slide";
        } else if (ev.event_type === "key_moment") {
          c = "blue";
          b = "Milestone";
        }

        addEvent(
          t,
          ev.description || "Meeting Event",
          ev.reference?.text || ev.details,
          ev.event_type || "topic_transition",
          ev.speaker,
          b,
          c
        );
      }
    }

    // 2. Add transcript progression & speaker dialogue shifts
    if (transcriptSegments && transcriptSegments.length > 0) {
      const firstSeg = transcriptSegments[0];
      const startTs = firstSeg.start_time ?? 0;
      addEvent(
        startTs,
        "Meeting Started & Session Opened",
        firstSeg.text
          ? `${firstSeg.speaker || "Speaker"}: "${firstSeg.text.slice(0, 130)}${firstSeg.text.length > 130 ? "..." : ""}"`
          : "Meeting recording session began.",
        "key_moment",
        firstSeg.speaker,
        "Kickoff",
        "blue"
      );

      let lastRecordedTs = startTs;
      let lastSpeaker = firstSeg.speaker;

      for (let i = 1; i < transcriptSegments.length; i++) {
        const seg = transcriptSegments[i];
        const segTs =
          seg.start_time ??
          (meeting?.duration ? (i / transcriptSegments.length) * meeting.duration : i * 25);
        const speakerChanged = seg.speaker && seg.speaker !== lastSpeaker;
        const timeGap = segTs - lastRecordedTs;

        if ((speakerChanged && timeGap >= 40) || timeGap >= 150) {
          addEvent(
            segTs,
            `${seg.speaker || "Speaker"} Dialogue Shift`,
            seg.text
              ? `"${seg.text.slice(0, 140)}${seg.text.length > 140 ? "..." : ""}"`
              : undefined,
            "topic_transition",
            seg.speaker,
            "Dialogue",
            "blue"
          );
          lastRecordedTs = segTs;
          lastSpeaker = seg.speaker;
        }
      }
    }

    // 3. Add Key Decisions
    if (displayDecisions && displayDecisions.length > 0) {
      displayDecisions.forEach((dec, idx) => {
        let ts = 0;
        if (typeof dec.timestamp === "number") ts = dec.timestamp;
        else if (typeof dec.timestamp === "string") ts = parseFloat(dec.timestamp) || 0;
        else if (meeting?.duration) {
          ts = Math.round(((idx + 1) / (displayDecisions.length + 1)) * meeting.duration * 0.75 + 60);
        } else {
          ts = (idx + 1) * 200;
        }

        addEvent(
          ts,
          dec.decision || "Key Strategic Decision",
          dec.description && dec.description !== dec.decision ? dec.description : undefined,
          "decision",
          dec.speaker,
          "Decision",
          "amber"
        );
      });
    }

    // 4. Add Action Items
    if (localActionItems && localActionItems.length > 0) {
      localActionItems.slice(0, 10).forEach((item, idx) => {
        let ts = 0;
        if (meeting?.duration) {
          ts = Math.round(((idx + 1) / (localActionItems.length + 1)) * meeting.duration * 0.85 + 90);
        } else {
          ts = (idx + 1) * 240;
        }

        addEvent(
          ts,
          item.task || "Action Commitment Assigned",
          item.assignee
            ? `Assigned to ${item.assignee}${item.due_date ? ` · Due: ${item.due_date}` : ""}`
            : item.description,
          "action_assigned",
          item.assignee,
          "Action Item",
          "emerald"
        );
      });
    }

    // 5. Add Risks
    if (activeRisks && activeRisks.length > 0) {
      activeRisks.forEach((r: any, idx: number) => {
        const riskText = typeof r === "string" ? r : r.risk || r.title || "";
        let ts = 0;
        if (meeting?.duration) {
          ts = Math.round(((idx + 1) / (activeRisks.length + 1)) * meeting.duration * 0.6 + 45);
        } else {
          ts = (idx + 1) * 160;
        }

        addEvent(
          ts,
          "Strategic Risk / Blocker Identified",
          riskText,
          "risk_raised",
          null,
          "Risk Alert",
          "rose"
        );
      });
    }

    // 6. Add OCR slides
    if (ocrResults && ocrResults.length > 0) {
      ocrResults.forEach((ocr: any) => {
        const ts = ocr.frame_timestamp || 0;
        addEvent(
          ts,
          "Slide / Screen Presentation Captured",
          ocr.text ? ocr.text.slice(0, 120) : undefined,
          "slide_detected",
          null,
          "Slide",
          "purple"
        );
      });
    }

    // 7. Add Meeting Adjournment
    if (meeting?.duration && meeting.duration > 60) {
      addEvent(
        meeting.duration,
        "Meeting Adjourned & Summary Concluded",
        "Session concluded with alignment on key deliverables and follow-up milestones.",
        "key_moment",
        null,
        "Conclusion",
        "blue"
      );
    }

    // Sort ascending by timestamp
    events.sort((a, b) => a.timestamp - b.timestamp);
    return events;
  })();

  // ── Full Completed Meeting Workspace ──
  const tabConfigs = [
    { id: "overview", label: "Overview", icon: Sparkles },
    { id: "transcript", label: "Transcript", icon: FileText, count: transcriptSegments.length },
    { id: "summary", label: "Summary", icon: Sparkles },
    { id: "actions", label: "Actions", icon: ListTodo, count: localActionItems.length },
    { id: "decisions", label: "Decisions", icon: Scale, count: displayDecisions.length || keyDecisions.length },
    { id: "timeline", label: "Timeline", icon: Clock, count: activeTimelineEvents.length },
    { id: "speakers", label: "Speakers", icon: Users },
    { id: "risks", label: "Risks", icon: ShieldAlert, count: activeRisks.length },
    { id: "ocr", label: "OCR Slides", icon: ImageIcon, count: ocrResults.length },
  ];

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-24 space-y-4">
        <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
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

  return (
    <div className="max-w-7xl mx-auto space-y-3 sm:space-y-3.5">
      {/* ── Intelligence Progress Overlay ─────────────────────────────────── */}
      <AnimatePresence>
        {intelligenceLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 dark:bg-black/75 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-lg mx-4 rounded-2xl border border-amber-500/30 bg-[var(--bg-modal)] p-6 sm:p-7 shadow-2xl shadow-stone-900/10 dark:shadow-black/70 backdrop-blur-2xl overflow-hidden"
            >
              {/* Top ambient brand accent bar */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-[#9b2c2c] to-amber-600" />

              {/* Header */}
              <div className="flex items-center gap-3.5 mb-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 shadow-sm flex-shrink-0 text-amber-700 dark:text-amber-400">
                  <Sparkles className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-lg text-[var(--text-primary)] tracking-tight">
                    Running Full Intelligence
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Multi-agent AI analysis pipeline
                  </p>
                </div>
                <div className="ml-auto text-right">
                  <span className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                    {intelligenceProgress}%
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="relative h-2.5 w-full rounded-full bg-[var(--bg-input)] border border-amber-500/20 overflow-hidden mb-5">
                <motion.div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-500 via-[#9b2c2c] to-amber-600"
                  initial={{ width: "0%" }}
                  animate={{ width: `${intelligenceProgress}%` }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                />
                {/* Shimmer sweep */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 dark:via-white/15 to-transparent -translate-x-full animate-[shimmer_2s_linear_infinite]" />
              </div>

              {/* Agent stages */}
              {(() => {
                const STAGES = [
                  { label: "Loading transcript chunks",     icon: "📄", agent: null },
                  { label: "Supervisor routing agents",     icon: "🔀", agent: "Supervisor" },
                  { label: "Summarizing meeting",           icon: "✍️", agent: "Summarizer" },
                  { label: "Extracting action items",       icon: "✅", agent: "Action Items" },
                  { label: "Identifying decisions",         icon: "⚖️",  agent: "Decisions" },
                  { label: "Detecting risks & blockers",    icon: "🛡️", agent: "Risk Detector" },
                  { label: "Persisting results",            icon: "💾", agent: null },
                  { label: "Finalising intelligence",       icon: "🏁", agent: null },
                ];
                return (
                  <div className="space-y-1.5">
                    {STAGES.map((stage, idx) => {
                      const isDone    = intelligenceProgress === 100 || idx < intelligenceStep;
                      const isActive  = !isDone && idx === intelligenceStep;
                      const isPending = !isDone && !isActive;
                      return (
                        <div
                          key={idx}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 transition-all duration-300 ${
                            isActive
                              ? "bg-amber-500/15 border border-amber-500/35 shadow-sm"
                              : isDone
                              ? "bg-emerald-500/[0.06] border border-emerald-500/20 dark:bg-emerald-500/[0.08]"
                              : "border border-transparent opacity-40"
                          }`}
                        >
                          {/* Status icon */}
                          <div className="w-5 flex-shrink-0 text-center flex items-center justify-center">
                            {isDone ? (
                              <span className="text-emerald-600 dark:text-emerald-400 text-sm font-bold leading-none">✓</span>
                            ) : isActive ? (
                              <Loader2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 animate-spin" />
                            ) : (
                              <span className="text-xs text-[var(--text-muted)]">○</span>
                            )}
                          </div>
                          {/* Stage label */}
                          <span className={`text-xs flex-1 ${
                            isDone
                              ? "text-[var(--text-primary)] font-medium"
                              : isActive
                              ? "text-amber-900 dark:text-amber-200 font-semibold"
                              : "text-[var(--text-muted)]"
                          }`}>
                            {stage.label}
                          </span>
                          {/* Agent badge */}
                          {stage.agent && (
                            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                              isDone
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                                : isActive
                                ? "bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/35"
                                : "bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border-color)]"
                            }`}>
                              {stage.agent}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Footer note */}
              <p className="mt-5 text-center text-[11px] text-[var(--text-muted)] leading-relaxed">
                AI agents run sequentially to respect rate limits.
                This typically takes 2–4 minutes on the first run.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Header Bar */}
      <BlurFade delay={0.02} inView={false}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-md shadow-sm">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                {meeting.title}
              </h1>
              <MeetingStatusBadge status={meeting.status} size="default" />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-amber-400/70" />
                {new Date(meeting.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              {meeting.duration && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-amber-400/70" />
                  <span className="font-mono text-amber-300/90">{formatTime(meeting.duration)}</span>
                </span>
              )}
              {meeting.language && (
                <span className="uppercase text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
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
              className="gap-1.5 border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-amber-200 hover:border-amber-500/35"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? "animate-spin text-amber-400" : "text-amber-400/80"}`} />
              <span>{reprocessing ? "Reprocessing..." : "Reprocess"}</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleteModal(true)}
              className="gap-1.5 border-rose-500/30 bg-rose-500/10 text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 hover:border-rose-500/50 cursor-pointer transition-colors"
              title="Delete this meeting"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              <span>Delete</span>
            </Button>

            <Button
              size="sm"
              onClick={handleRunIntelligence}
              disabled={intelligenceLoading}
              className="gap-2 bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold shadow-lg shadow-red-950/40 border border-amber-500/35 cursor-pointer"
            >
              {intelligenceLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-200" />
                  <span>Synthesizing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-amber-200" />
                  <span>
                    {intelligenceData || cachedIntelligence
                      ? "Re-run Full Intelligence"
                      : "Run Full Intelligence"}
                  </span>
                </>
              )}
            </Button>
          </div>
        </div>
      </BlurFade>

      {/* Intelligence inline feedback banners */}
      <AnimatePresence>
        {intelligenceError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-300"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="flex-1">
              <span className="font-semibold">Intelligence pipeline failed: </span>
              {intelligenceError}
            </div>
            <button
              onClick={() => setIntelligenceError(null)}
              className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200 transition-colors flex-shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
        {!intelligenceError && justSynthesized && !intelligenceLoading && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-300"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold">Intelligence synthesis complete.</span>
              <span className="text-emerald-700/80 dark:text-emerald-400/70 hidden sm:inline">All summary, action items, risks, and timeline have been updated.</span>
            </div>
            <button
              onClick={() => setJustSynthesized(false)}
              className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 transition-colors flex-shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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
                    ? "text-[#9b2c2c] dark:text-amber-200 font-bold"
                    : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-amber-100 hover:bg-amber-500/10"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="meeting-workspace-tab-indicator"
                    className="absolute inset-0 rounded-lg bg-amber-500/15 dark:bg-gradient-to-r dark:from-red-900/35 dark:via-amber-900/20 dark:to-transparent border border-amber-500/40 shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon className={`h-3.5 w-3.5 ${isActive ? "text-amber-600 dark:text-amber-400" : "text-stone-400 dark:text-[var(--text-muted)]"}`} />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold ${
                        isActive
                          ? "bg-amber-500/20 text-[#9b2c2c] dark:text-amber-200 border border-amber-500/30"
                          : "bg-[var(--bg-input)] text-stone-500 dark:text-[var(--text-muted)] border border-[var(--border-color)]"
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
            <div className="space-y-3.5 sm:space-y-4">
              {/* Executive Brief Structured Card (Filtered without duplicate risks/next-steps) */}
              {(() => {
                const overviewSections = parsedSummarySections.filter(
                  (sec) => sec.type !== "risks" && sec.type !== "next_steps"
                );

                const primarySection =
                  overviewSections[0] ||
                  parsedSummarySections.find((s) => s.type === "decisions") ||
                  parsedSummarySections[0];

                if (!primarySection) {
                  return (
                    <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-950/20 via-[var(--bg-card)] to-[var(--bg-card)] p-4 sm:p-5 backdrop-blur-md shadow-sm">
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400">
                            <Sparkles className="h-4 w-4" />
                          </div>
                          <h3 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">Executive Brief</h3>
                        </div>
                        <button
                          onClick={() => setActiveTab("summary")}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                        >
                          <span>Full Summary</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {activeSummaryText ||
                          meeting.description ||
                          "Executive synthesis is ready. Explore key takeaways, action items, and diarized transcripts below."}
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.03] dark:bg-amber-950/[0.08] p-4 sm:p-5 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400">
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <h4 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">
                          {primarySection.title === "Key Decisions"
                            ? "Executive Brief — Key Strategic Decisions"
                            : toTitleCase(primarySection.title)}
                        </h4>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 hidden sm:inline-block">
                          Executive Brief
                        </span>
                        <button
                          onClick={() => setActiveTab("summary")}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                        >
                          <span>Full Summary</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {primarySection.items && primarySection.items.length > 0 ? (
                      <ul className="space-y-2 pt-0.5">
                        {primarySection.items.map((item, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                            <span className="leading-relaxed">{capitalizeFirstLetter(item)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                        {capitalizeFirstLetter(primarySection.content)}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* KPI Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <StatCard
                  title="Action Items"
                  value={localActionItems.length || intelligenceData?.action_items?.total || 0}
                  icon={<ListTodo className="h-4 w-4 text-emerald-400" />}
                  description="Tasks & commitments identified"
                  variant="glow"
                  className="cursor-pointer"
                  onClick={() => setActiveTab("actions")}
                />
                <StatCard
                  title="Key Decisions"
                  value={displayDecisions.length || keyDecisions.length || intelligenceData?.decisions?.total || 0}
                  icon={<Scale className="h-4 w-4 text-amber-500 dark:text-amber-400" />}
                  description="Consensus & milestone resolutions"
                  variant="default"
                  className="cursor-pointer"
                  onClick={() => setActiveTab("decisions")}
                />
                <StatCard
                  title="Risks Detected"
                  value={activeRisks.length || intelligenceData?.risks?.total || 0}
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

              {/* Executive Intelligence Grid — 2 Remaining Cards (Risks & Speakers) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">

                {/* 1. Strategic Risks & Friction Points */}
                <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 flex flex-col justify-between shadow-sm hover:border-rose-500/25 transition-all">
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                          <ShieldAlert className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-serif font-bold text-sm text-[var(--text-primary)]">
                            Strategic Risks & Blockers
                          </h4>
                          <p className="text-[11px] text-[var(--text-secondary)]">Potential friction & compliance points</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("risks")}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>View matrix ({activeRisks.length})</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {activeRisks.length > 0 ? (
                      <div className="space-y-2.5">
                        {activeRisks.slice(0, 3).map((riskItem: any, idx: number) => {
                          const riskText = typeof riskItem === "string" ? riskItem : riskItem.risk || riskItem.title || riskItem.description || "";
                          const sev = ((riskItem.severity || "medium") as string).toLowerCase();
                          const isHigh = sev === "high" || sev === "critical";

                          return (
                            <div
                              key={idx}
                              onClick={() => setActiveTab("risks")}
                              className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 hover:border-rose-500/30 hover:bg-rose-500/[0.04] transition-all cursor-pointer group"
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`mt-0.5 flex-shrink-0 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded tracking-wider ${
                                    isHigh
                                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                  }`}
                                >
                                  {sev}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] group-hover:text-rose-600 dark:group-hover:text-rose-400 leading-snug transition-colors line-clamp-2">
                                    {capitalizeFirstLetter(riskText)}
                                  </p>
                                  {riskItem.mitigation && (
                                    <p className="mt-1 text-[11px] text-[var(--text-muted)] line-clamp-1 italic">
                                      Mitigation: {riskItem.mitigation}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 py-4 text-center font-medium">
                        ✓ No critical blockers or high-risk compliance alerts flagged.
                      </p>
                    )}
                  </div>
                </div>

                {/* 2. Speaker Participation & Engagement Distribution */}
                <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 flex flex-col justify-between shadow-sm hover:border-blue-500/25 transition-all">
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                          <Users className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-serif font-bold text-sm text-[var(--text-primary)]">
                            Speaker Dialogue Share
                          </h4>
                          <p className="text-[11px] text-[var(--text-secondary)]">Diarized speech contribution breakdown</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("speakers")}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>View diarization</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {(() => {
                      const counts: Record<string, number> = {};
                      let totalSegments = 0;
                      transcriptSegments.forEach((seg) => {
                        const spk = seg.speaker || "Speaker 1";
                        counts[spk] = (counts[spk] || 0) + 1;
                        totalSegments++;
                      });

                      const speakerList = Object.entries(counts).map(([name, count]) => ({
                        name,
                        count,
                        pct: totalSegments > 0 ? Math.round((count / totalSegments) * 100) : 0,
                      })).sort((a, b) => b.count - a.count);

                      if (speakerList.length === 0) {
                        return (
                          <p className="text-xs text-[var(--text-muted)] py-4 text-center italic">
                            Speaker breakdown will appear once transcription analysis is loaded.
                          </p>
                        );
                      }

                      return (
                        <div className="space-y-3 pt-1">
                          {/* Segmented multi-color progress bar */}
                          <div className="h-2 w-full rounded-full bg-[var(--bg-input)] overflow-hidden flex">
                            {speakerList.map((spk, i) => {
                              const colors = [
                                "bg-amber-500",
                                "bg-[#9b2c2c]",
                                "bg-emerald-500",
                                "bg-blue-500",
                                "bg-purple-500",
                              ];
                              return (
                                <div
                                  key={spk.name}
                                  style={{ width: `${spk.pct}%` }}
                                  className={`${colors[i % colors.length]} h-full transition-all`}
                                  title={`${spk.name}: ${spk.pct}%`}
                                />
                              );
                            })}
                          </div>

                          {/* Individual speaker stats */}
                          <div className="space-y-2">
                            {speakerList.slice(0, 3).map((spk, i) => {
                              const dotColors = [
                                "bg-amber-500",
                                "bg-[#9b2c2c]",
                                "bg-emerald-500",
                                "bg-blue-500",
                                "bg-purple-500",
                              ];
                              return (
                                <div
                                  key={spk.name}
                                  onClick={() => {
                                    setSelectedSpeakerTab(spk.name);
                                    setActiveTab("speakers");
                                  }}
                                  className="flex items-center justify-between p-2 rounded-lg bg-[var(--bg-input)]/40 hover:bg-blue-500/10 border border-transparent hover:border-blue-500/20 cursor-pointer transition-all text-xs"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className={`h-2.5 w-2.5 rounded-full ${dotColors[i % dotColors.length]}`} />
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {spk.name}
                                    </span>
                                    <span className="text-[10px] text-[var(--text-muted)]">
                                      ({spk.count} dialogue turns)
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                                    {spk.pct}%
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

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
                            ? "bg-gradient-to-r from-[#9b2c2c] to-[#b45309] text-white shadow-sm"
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
                                ? "bg-gradient-to-r from-[#9b2c2c] to-[#b45309] text-white shadow-sm"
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
                            <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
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
                        <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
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
            {(() => {
              const summaryText =
                intelligenceData?.summary?.detailed_summary ||
                summaries[0]?.summary ||
                summaries[0]?.content ||
                intelligenceData?.summary?.executive_summary ||
                intelligenceData?.summary?.executive_brief ||
                meeting.description;

              const hasSummary = Boolean(summaryText && summaryText.trim().length > 0);
              const parsedSections = hasSummary ? parseExecutiveSummary(summaryText as string) : [];
              const keyPoints =
                (summaries[0]?.key_points && Array.isArray(summaries[0]?.key_points)
                  ? summaries[0].key_points
                  : null) ||
                intelligenceData?.summary?.key_points ||
                intelligenceData?.summary?.topics;

              if (!hasSummary) {
                return (
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center space-y-4 shadow-sm">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-[var(--text-primary)] text-base">
                        No Summary Generated Yet
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto mt-1">
                        Run our multi-agent AI pipeline to generate an executive brief, key discussion topics, and comprehensive takeaways.
                      </p>
                    </div>
                    <Button
                      onClick={handleRunIntelligence}
                      disabled={intelligenceLoading}
                      className="bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold shadow-lg shadow-red-950/30 gap-2 cursor-pointer"
                    >
                      {intelligenceLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
                          Synthesizing Meeting Summary...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4 text-amber-200" />
                          Run Full Intelligence
                        </>
                      )}
                    </Button>
                  </div>
                );
              }

              return (
                <div className="space-y-4 sm:space-y-5">
                  {/* Render Parsed Structured Sections */}
                  {parsedSections.map((sec, idx) => {
                    if (sec.type === "decisions") {
                      const decItems = (sec.items && sec.items.length > 0
                        ? sec.items
                        : splitIntoBulletPoints(sec.content)
                      ).filter((t) => !t.toLowerCase().includes("no decision") && !t.toLowerCase().includes("none identified"));

                      return (
                        <div
                          key={idx}
                          className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.03] dark:bg-amber-950/[0.08] p-5 sm:p-6 space-y-3.5 shadow-sm"
                        >
                          <div className="flex items-center justify-between border-b border-amber-500/20 pb-2.5">
                            <h4 className="font-bold text-amber-600 dark:text-amber-400 text-sm sm:text-base flex items-center gap-2">
                              <Scale className="h-4 w-4" /> {toTitleCase(sec.title)}
                            </h4>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                              Decisions & Consensus
                            </span>
                          </div>
                          {decItems.length > 0 ? (
                            <ul className="space-y-2 pt-1">
                              {decItems.map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                                  <span className="leading-relaxed">{capitalizeFirstLetter(item)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                              {capitalizeFirstLetter(sec.content)}
                            </p>
                          )}
                        </div>
                      );
                    }

                    if (sec.type === "risks") {
                      // Synchronize with activeRisks so whatever is shown in the Risks section is shown here too
                      const riskList: string[] =
                        activeRisks.length > 0
                          ? activeRisks.map((r: any) => r.risk || r.description || "")
                          : (sec.items && sec.items.length > 0
                              ? sec.items
                              : splitIntoBulletPoints(sec.content)
                            ).filter(
                              (item) =>
                                !item.toLowerCase().includes("none identified") &&
                                !item.toLowerCase().includes("no risk") &&
                                !item.toLowerCase().includes("none reported")
                            );

                      const hasRealRisks = riskList.length > 0;

                      return (
                        <div
                          key={idx}
                          className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.03] dark:bg-rose-950/[0.1] p-5 sm:p-6 space-y-3.5 shadow-sm"
                        >
                          <div className="flex items-center justify-between border-b border-rose-500/20 pb-2.5">
                            <h4 className="font-bold text-rose-600 dark:text-rose-400 text-sm sm:text-base flex items-center gap-2">
                              <ShieldAlert className="h-4 w-4" /> {toTitleCase(sec.title)}
                            </h4>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                              {hasRealRisks ? "Risks & Blockers" : "Session Clear"}
                            </span>
                          </div>
                          {hasRealRisks ? (
                            <ul className="space-y-2 pt-1">
                              {riskList.map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 mt-2 flex-shrink-0" />
                                  <span className="leading-relaxed">{capitalizeFirstLetter(item)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-2 pt-1 font-medium">
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                              No active risks, blockers, or critical vulnerabilities were identified during this session.
                            </p>
                          )}
                        </div>
                      );
                    }

                    if (sec.type === "next_steps") {
                      const nextItems = (sec.items && sec.items.length > 0
                        ? sec.items
                        : splitIntoBulletPoints(sec.content)
                      ).filter((t) => !t.toLowerCase().includes("none identified") && !t.toLowerCase().includes("no next steps") && !t.toLowerCase().includes("no action"));

                      return (
                        <div
                          key={idx}
                          className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.03] dark:bg-emerald-950/[0.1] p-5 sm:p-6 space-y-3.5 shadow-sm"
                        >
                          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2.5">
                            <h4 className="font-bold text-emerald-600 dark:text-emerald-400 text-sm sm:text-base flex items-center gap-2">
                              <ListTodo className="h-4 w-4" /> {toTitleCase(sec.title)}
                            </h4>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                              Next Steps & Actions
                            </span>
                          </div>
                          {nextItems.length > 0 ? (
                            <ul className="space-y-2 pt-1">
                              {nextItems.map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                                  <span className="leading-relaxed">{capitalizeFirstLetter(item)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                              {capitalizeFirstLetter(sec.content)}
                            </p>
                          )}
                        </div>
                      );
                    }

                    // Default Overview / Theme card
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-3.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400">
                              <Sparkles className="h-4 w-4" />
                            </div>
                            <h4 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">
                              {toTitleCase(sec.title)}
                            </h4>
                          </div>
                          <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full">
                            Executive Synthesis
                          </span>
                        </div>

                        {sec.items && sec.items.length > 0 ? (
                          <ul className="space-y-2 pt-1">
                            {sec.items.map((item, i) => (
                              <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                                <span className="leading-relaxed">{capitalizeFirstLetter(item)}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="space-y-2.5">
                            {sec.content.split("\n\n").map((para, pIdx) => (
                              <p
                                key={pIdx}
                                className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line"
                              >
                                {capitalizeFirstLetter(para)}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Fallback Risks Card if activeRisks exists but parsedSections missed it */}
                  {!parsedSections.some((s) => s.type === "risks") && activeRisks.length > 0 && (
                    <div className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.03] dark:bg-rose-950/[0.1] p-5 sm:p-6 space-y-3.5 shadow-sm">
                      <div className="flex items-center justify-between border-b border-rose-500/20 pb-2.5">
                        <h4 className="font-bold text-rose-600 dark:text-rose-400 text-sm sm:text-base flex items-center gap-2">
                          <ShieldAlert className="h-4 w-4" /> Risks & Blockers
                        </h4>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                          Risks & Blockers
                        </span>
                      </div>
                      <ul className="space-y-2 pt-1">
                        {activeRisks.map((r: any, i: number) => (
                          <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-500 mt-2 flex-shrink-0" />
                            <span className="leading-relaxed">{capitalizeFirstLetter(r.risk || r.description || "")}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Key Highlights / Topics */}
                  {keyPoints && keyPoints.length > 0 && (
                    <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-3.5 shadow-sm">
                      <h4 className="font-semibold text-amber-600 dark:text-amber-400 text-sm sm:text-base flex items-center gap-2">
                        <Sparkles className="h-4 w-4" /> Key Discussion Points & Topics
                      </h4>
                      <ul className="space-y-2.5 pt-1">
                        {keyPoints.map((point: any, i: number) => {
                          const pointText = typeof point === "string" ? point : point.topic || point.title || JSON.stringify(point);
                          return (
                            <li
                              key={i}
                              className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                              <span className="leading-relaxed">{pointText}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })()}
          </BlurFade>
        )}

        {/* ── TAB: ACTIONS ── */}
        {activeTab === "actions" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {/* Actions Header & Filter Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-sm backdrop-blur-md">
                {/* Left: Stats & Progress */}
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex-shrink-0 shadow-sm">
                    <ListTodo className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-serif font-bold text-sm sm:text-base text-[var(--text-primary)]">
                        Action Items & Commitments
                      </h3>
                      {(() => {
                        const total = localActionItems.length;
                        const done = localActionItems.filter((a) => {
                          const s = (a.status || "open").toLowerCase();
                          return s === "done" || s === "completed" || s === "closed";
                        }).length;
                        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                        return (
                          <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                            {done}/{total} closed ({pct}%)
                          </span>
                        );
                      })()}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Click task or status badge to close/reopen commitments
                    </p>
                  </div>
                </div>

                {/* Right: Filter Buttons & Search */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-44">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <Input
                      type="text"
                      placeholder="Search actions..."
                      value={actionSearchQuery}
                      onChange={(e) => setActionSearchQuery(e.target.value)}
                      className="pl-8 h-8 text-xs bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-primary)]"
                    />
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] p-0.5">
                    {(() => {
                      const total = localActionItems.length;
                      const openCount = localActionItems.filter((a) => {
                        const s = (a.status || "open").toLowerCase();
                        return s === "open" || s === "in_progress";
                      }).length;
                      const closedCount = total - openCount;

                      return [
                        { id: "all", label: "All", count: total },
                        { id: "open", label: "Open", count: openCount },
                        { id: "closed", label: "Closed", count: closedCount },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setActionFilter(f.id as any)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            actionFilter === f.id
                              ? "bg-gradient-to-r from-[#9b2c2c] to-[#b45309] text-white shadow-sm"
                              : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-[var(--text-primary)] hover:bg-amber-500/10"
                          }`}
                        >
                          {f.label} ({f.count})
                        </button>
                      ));
                    })()}
                  </div>
                </div>
              </div>

              {/* Action Items List */}
              {(() => {
                const filteredActions = localActionItems
                  .filter((a) => {
                    const status = (a.status || "open").toLowerCase();
                    const isDone = status === "done" || status === "completed" || status === "closed";
                    if (actionFilter === "open") return !isDone;
                    if (actionFilter === "closed") return isDone;
                    return true;
                  })
                  .filter((a) => {
                    if (!actionSearchQuery) return true;
                    const q = actionSearchQuery.toLowerCase();
                    return (
                      (a.task || a.description || "").toLowerCase().includes(q) ||
                      (a.assignee || "").toLowerCase().includes(q)
                    );
                  });

                if (filteredActions.length === 0) {
                  return (
                    <EmptyState
                      variant="compact"
                      icon={<ListTodo className="h-7 w-7 text-emerald-500" />}
                      title={
                        localActionItems.length === 0
                          ? "No action items recorded"
                          : "No matching action items"
                      }
                      description={
                        localActionItems.length === 0
                          ? "Run the AI intelligence orchestrator to automatically detect tasks and assignees."
                          : "Try clearing your search or filter criteria to see all action items."
                      }
                    />
                  );
                }

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {filteredActions.map((item, idx) => {
                      const status = (item.status || "open").toLowerCase();
                      const isDone = status === "done" || status === "completed" || status === "closed";
                      const isToggling = togglingActionId === item.id;

                      return (
                        <motion.div
                          key={item.id || idx}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2 }}
                          className={`rounded-2xl border p-4 sm:p-4.5 transition-all duration-200 shadow-sm backdrop-blur-md relative overflow-hidden group ${
                            isDone
                              ? "border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-emerald-950/[0.12] hover:border-emerald-500/40"
                              : "border-[var(--border-color)] bg-[var(--bg-card)] hover:border-amber-500/35 hover:shadow-md"
                          }`}
                        >
                          <div className="flex items-start gap-3.5">
                            {/* Checkbox Trigger */}
                            <button
                              type="button"
                              onClick={() => handleToggleActionStatus(item)}
                              disabled={isToggling}
                              title={isDone ? "Click to Reopen" : "Click to Close"}
                              className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border transition-all cursor-pointer ${
                                isDone
                                  ? "bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-600/30"
                                  : "border-stone-400 dark:border-stone-600 bg-stone-100 dark:bg-stone-900 text-transparent hover:border-amber-500 hover:bg-amber-500/10"
                              }`}
                            >
                              {isToggling ? (
                                <Loader2 className="h-3 w-3 animate-spin text-amber-500" />
                              ) : isDone ? (
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 stroke-[2] opacity-0 group-hover:opacity-40 group-hover:text-amber-600" />
                              )}
                            </button>

                            {/* Task Content */}
                            <div className="flex-1 min-w-0 space-y-2.5">
                              <div className="flex items-start justify-between gap-3">
                                <p
                                  onClick={() => handleToggleActionStatus(item)}
                                  className={`text-sm font-semibold leading-snug cursor-pointer transition-all ${
                                    isDone
                                      ? "line-through text-stone-500 dark:text-stone-400 opacity-75"
                                      : "text-[var(--text-primary)] hover:text-[#9b2c2c] dark:hover:text-amber-300"
                                  }`}
                                >
                                  {item.task || item.description}
                                </p>

                                {/* Action Toggle Status Badge */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleActionStatus(item)}
                                  disabled={isToggling}
                                  title={isDone ? "Click to Reopen" : "Click to Close task"}
                                  className={`flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer select-none ${
                                    isDone
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25"
                                      : "bg-amber-500/10 text-amber-800 dark:text-amber-400 border border-amber-500/25 hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-400 hover:border-emerald-500/30"
                                  }`}
                                >
                                  {isDone ? (
                                    <>
                                      <Check className="h-3 w-3 stroke-[2.5]" />
                                      <span>Closed</span>
                                      <span className="text-[9px] opacity-75 font-normal ml-0.5 group-hover:inline hidden">↺ Reopen</span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                      <span>Open</span>
                                      <span className="text-[9px] opacity-75 font-normal ml-0.5 group-hover:inline hidden">✓ Close</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Footer Metadata */}
                              <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                                {item.assignee && (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-color)] text-[11px] text-[var(--text-primary)] font-medium">
                                    <User className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                    <span>{item.assignee}</span>
                                  </span>
                                )}

                                {item.due_date && (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-color)] text-[11px] text-[var(--text-muted)] font-mono">
                                    <Calendar className="h-3 w-3" />
                                    <span>{item.due_date}</span>
                                  </span>
                                )}

                                <span className="ml-auto text-[10px] text-[var(--text-muted)] font-medium">
                                  {isDone ? "Status: Completed" : "Status: Open action"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: DECISIONS ── */}
        {activeTab === "decisions" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {displayDecisions.length > 0 ? (
                <div className="space-y-3">
                  {displayDecisions.map((dec, idx) => (
                    <div
                      key={dec.id || idx}
                      className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.03] dark:bg-amber-950/[0.08] p-4 sm:p-5 space-y-2 hover:border-amber-500/40 transition-all shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-bold mt-0.5 border border-amber-500/30">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)] leading-snug">
                              {dec.decision}
                            </h4>
                            {dec.description && dec.description !== dec.decision && (
                              <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">{dec.description}</p>
                            )}
                          </div>
                        </div>
                        {dec.speaker && (
                          <span className="flex-shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                            {dec.speaker}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={<Scale className="h-7 w-7 text-amber-500 dark:text-amber-400" />}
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
            <div className="space-y-4">
              {/* Header & Filter Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-sm">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                  <Input
                    type="text"
                    placeholder="Search chronological timeline events..."
                    value={timelineSearchQuery}
                    onChange={(e) => setTimelineSearchQuery(e.target.value)}
                    className="pl-9 bg-[var(--bg-input)] border-[var(--border-color)] text-xs h-8 text-[var(--text-primary)]"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {[
                    { id: "all", label: "All", count: activeTimelineEvents.length },
                    {
                      id: "decision",
                      label: "Decisions",
                      count: activeTimelineEvents.filter((e) => e.event_type === "decision").length,
                    },
                    {
                      id: "action_assigned",
                      label: "Actions",
                      count: activeTimelineEvents.filter((e) => e.event_type === "action_assigned").length,
                    },
                    {
                      id: "topic_transition",
                      label: "Topics",
                      count: activeTimelineEvents.filter(
                        (e) => e.event_type === "topic_transition" || e.event_type === "key_moment"
                      ).length,
                    },
                    {
                      id: "risk_raised",
                      label: "Risks",
                      count: activeTimelineEvents.filter((e) => e.event_type === "risk_raised").length,
                    },
                    {
                      id: "slide_detected",
                      label: "Slides",
                      count: activeTimelineEvents.filter((e) => e.event_type === "slide_detected").length,
                    },
                  ].map((filter) => {
                    const isSel = timelineFilter === filter.id;
                    return (
                      <button
                        key={filter.id}
                        onClick={() => setTimelineFilter(filter.id)}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1 ${
                          isSel
                            ? "bg-gradient-to-r from-[#9b2c2c] to-[#b45309] text-white shadow-sm"
                            : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-amber-500/10"
                        }`}
                      >
                        <span>{filter.label}</span>
                        {filter.count > 0 && (
                          <span
                            className={`text-[10px] opacity-80 ${
                              isSel ? "text-amber-100" : "text-[var(--text-muted)]"
                            }`}
                          >
                            ({filter.count})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filtered Timeline Stream */}
              {(() => {
                const filteredEvents = activeTimelineEvents
                  .filter((e) => {
                    if (timelineFilter === "all") return true;
                    if (timelineFilter === "topic_transition") {
                      return e.event_type === "topic_transition" || e.event_type === "key_moment";
                    }
                    return e.event_type === timelineFilter;
                  })
                  .filter((e) => {
                    if (!timelineSearchQuery) return true;
                    const q = timelineSearchQuery.toLowerCase();
                    return (
                      e.title.toLowerCase().includes(q) ||
                      (e.description && e.description.toLowerCase().includes(q)) ||
                      (e.speaker && e.speaker.toLowerCase().includes(q)) ||
                      e.badge.toLowerCase().includes(q)
                    );
                  });

                if (filteredEvents.length === 0) {
                  return (
                    <EmptyState
                      variant="compact"
                      icon={<Clock className="h-7 w-7 text-amber-500 dark:text-amber-400" />}
                      title="No timeline events found"
                      description={
                        timelineSearchQuery
                          ? "No timeline events matched your search query."
                          : "No events extracted for this filter."
                      }
                      action={
                        timelineSearchQuery
                          ? {
                              label: "Clear Search",
                              onClick: () => setTimelineSearchQuery(""),
                              variant: "outline",
                            }
                          : undefined
                      }
                    />
                  );
                }

                return (
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-7 shadow-sm">
                    <div className="relative pl-6 sm:pl-8 space-y-6 sm:space-y-7 before:absolute before:left-[11px] sm:before:left-[15px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gradient-to-b before:from-amber-500 before:via-amber-500/30 before:to-amber-500/10">
                      {filteredEvents.map((event, idx) => {
                        const isDecision = event.event_type === "decision";
                        const isAction = event.event_type === "action_assigned";
                        const isRisk = event.event_type === "risk_raised";
                        const isSlide = event.event_type === "slide_detected";

                        const dotBg = isDecision
                          ? "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)] ring-4 ring-amber-500/20"
                          : isAction
                          ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)] ring-4 ring-emerald-500/20"
                          : isRisk
                          ? "bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)] ring-4 ring-rose-500/20"
                          : isSlide
                          ? "bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.5)] ring-4 ring-purple-500/20"
                          : "bg-blue-500 ring-4 ring-blue-500/20";

                        const badgeStyle = isDecision
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                          : isAction
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : isRisk
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                          : isSlide
                          ? "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30"
                          : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30";

                        return (
                          <motion.div
                            key={event.id || idx}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18, delay: Math.min(idx * 0.02, 0.3) }}
                            className="relative group"
                          >
                            {/* Dot node */}
                            <span
                              className={`absolute -left-[30px] sm:-left-[37px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-card)] ${dotBg} transition-transform group-hover:scale-125`}
                            />

                            <div className="p-3.5 sm:p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 hover:bg-[var(--bg-input)]/70 hover:border-amber-500/30 transition-all space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md shadow-xs">
                                    {formatTime(event.timestamp)}
                                  </span>

                                  <span
                                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${badgeStyle}`}
                                  >
                                    {event.badge}
                                  </span>

                                  {event.speaker && (
                                    <span
                                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                                        getSpeakerBadgeStyle(event.speaker).bg
                                      } ${getSpeakerBadgeStyle(event.speaker).color} ${
                                        getSpeakerBadgeStyle(event.speaker).border
                                      }`}
                                    >
                                      {event.speaker}
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery(event.speaker || event.title.slice(0, 15));
                                    setActiveTab("transcript");
                                  }}
                                  className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                  <span>View in Transcript</span>
                                  <ChevronRight className="h-3 w-3" />
                                </button>
                              </div>

                              <div>
                                <h4 className="font-semibold text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
                                  {event.title}
                                </h4>
                                {event.description && (
                                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                                    {event.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </BlurFade>
        )}

        {/* ── TAB: SPEAKERS ── */}
        {activeTab === "speakers" && (
          <BlurFade delay={0.08} inView={false}>
            {(() => {
              const uniqueSpeakers = Array.from(
                new Set(transcriptSegments.map((s) => s.speaker || "Speaker 1"))
              );
              const totalTurns = transcriptSegments.length;

              const activeSpeakerDialogues = transcriptSegments
                .filter(
                  (s) =>
                    selectedSpeakerTab === "all" ||
                    (s.speaker || "Speaker 1") === selectedSpeakerTab
                )
                .filter((s) => {
                  if (!speakerSearchQuery) return true;
                  const q = speakerSearchQuery.toLowerCase();
                  return (
                    s.text.toLowerCase().includes(q) ||
                    (s.speaker || "").toLowerCase().includes(q)
                  );
                });

              return (
                <div className="space-y-5">
                  {/* Speaker Selection Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {/* All Speakers Card */}
                    <button
                      type="button"
                      onClick={() => setSelectedSpeakerTab("all")}
                      className={`text-left rounded-2xl border p-4 sm:p-5 transition-all duration-200 cursor-pointer shadow-sm group ${
                        selectedSpeakerTab === "all"
                          ? "border-amber-500 bg-amber-500/10 dark:bg-amber-950/20 ring-2 ring-amber-500/40 shadow-md"
                          : "border-[var(--border-color)] bg-[var(--bg-card)] hover:border-amber-500/40 hover:bg-amber-500/5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl flex items-center justify-center font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            <Users className="h-5 w-5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-[var(--text-primary)] group-hover:text-amber-500 transition-colors">
                              All Participants
                            </h4>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {totalTurns} total dialogue turns
                            </p>
                          </div>
                        </div>
                        {selectedSpeakerTab === "all" && (
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                        )}
                      </div>
                    </button>

                    {/* Individual Speaker Cards */}
                    {uniqueSpeakers.map((spk) => {
                      const count = transcriptSegments.filter(
                        (s) => (s.speaker || "Speaker 1") === spk
                      ).length;
                      const percentage =
                        totalTurns > 0 ? Math.round((count / totalTurns) * 100) : 0;
                      const style = getSpeakerBadgeStyle(spk);
                      const isSelected = selectedSpeakerTab === spk;

                      return (
                        <button
                          key={spk}
                          type="button"
                          onClick={() => setSelectedSpeakerTab(isSelected ? "all" : spk)}
                          className={`text-left rounded-2xl border p-4 sm:p-5 transition-all duration-200 cursor-pointer shadow-sm group ${
                            isSelected
                              ? "border-amber-500 bg-amber-500/10 dark:bg-amber-950/20 ring-2 ring-amber-500/40 shadow-md"
                              : "border-[var(--border-color)] bg-[var(--bg-card)] hover:border-amber-500/40 hover:bg-amber-500/5"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div
                                className={`h-10 w-10 rounded-xl flex items-center justify-center font-bold border ${style.bg} ${style.color} ${style.border}`}
                              >
                                {spk.charAt(0) || "U"}
                              </div>
                              <div>
                                <h4 className="font-bold text-sm text-[var(--text-primary)] group-hover:text-amber-500 transition-colors">
                                  {spk}
                                </h4>
                                <p className="text-xs text-[var(--text-secondary)]">
                                  {count} turns ({percentage}%)
                                </p>
                              </div>
                            </div>
                            {isSelected && (
                              <span className="h-2 w-2 rounded-full bg-amber-500" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Speaker Dialogues Feed Header & Toolbar */}
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400">
                          <User className="h-4 w-4" />
                        </div>
                        <div>
                          <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                            {selectedSpeakerTab === "all"
                              ? "All Participant Dialogues"
                              : `${selectedSpeakerTab} — Spoken Dialogue Turns`}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Showing {activeSpeakerDialogues.length} dialogue segments
                          </p>
                        </div>
                      </div>

                      {/* Dialogue search input */}
                      <div className="flex items-center gap-2">
                        <div className="relative w-full sm:w-64">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <Input
                            type="text"
                            placeholder={`Search ${selectedSpeakerTab === "all" ? "dialogues" : selectedSpeakerTab}...`}
                            value={speakerSearchQuery}
                            onChange={(e) => setSpeakerSearchQuery(e.target.value)}
                            className="pl-8 h-8 text-xs bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-primary)]"
                          />
                        </div>

                        {selectedSpeakerTab !== "all" && (
                          <button
                            type="button"
                            onClick={() => setSelectedSpeakerTab("all")}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-amber-500/40 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            View All
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Dialogues List */}
                    <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                      {activeSpeakerDialogues.length > 0 ? (
                        activeSpeakerDialogues.map((seg, idx) => {
                          const style = getSpeakerBadgeStyle(seg.speaker);
                          return (
                            <div
                              key={seg.id || idx}
                              className="flex items-start gap-3.5 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 hover:bg-[var(--bg-input)] hover:border-amber-500/20 transition-all"
                            >
                              <div className="w-16 flex-shrink-0 pt-0.5">
                                <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                                  {formatTime(seg.start_time || idx * 120)}
                                </span>
                              </div>

                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold border ${style.bg} ${style.color} ${style.border}`}
                                  >
                                    <User className="h-3 w-3" />
                                    {seg.speaker}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                                  {seg.text}
                                </p>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                          No dialogue turns found for the selected criteria.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </BlurFade>
        )}

        {/* ── TAB: RISKS ── */}
        {activeTab === "risks" && (
          <BlurFade delay={0.08} inView={false}>
            <div className="space-y-4">
              {activeRisks.length > 0 ? (
                <div className="space-y-3">
                  {activeRisks.map((risk: any, i: number) => {
                    const isHigh = (risk.severity || "medium").toLowerCase() === "high";
                    return (
                      <div
                        key={i}
                        className={`rounded-2xl border p-4.5 sm:p-5 space-y-2.5 shadow-sm transition-all ${
                          isHigh
                            ? "border-rose-500/30 bg-rose-500/[0.04] dark:bg-rose-950/[0.12]"
                            : "border-amber-500/25 bg-amber-500/[0.03] dark:bg-amber-950/[0.08]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 shadow-xs">
                              <ShieldAlert className="h-4.5 w-4.5" />
                            </div>
                            <div className="space-y-1">
                              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)] leading-snug">
                                {capitalizeFirstLetter(risk.risk || risk.description)}
                              </h4>
                              {risk.mitigation && (
                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
                                  <strong className="text-[var(--text-primary)]">Recommended Mitigation:</strong>{" "}
                                  {capitalizeFirstLetter(risk.mitigation)}
                                </p>
                              )}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider flex-shrink-0 border ${
                              isHigh
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
                            }`}
                          >
                            {capitalizeFirstLetter(risk.severity || "Medium")} Severity
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={<ShieldAlert className="h-7 w-7 text-amber-500 dark:text-amber-400" />}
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
                      <div className="flex items-center justify-between text-xs text-amber-500 dark:text-amber-400 font-semibold">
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
                  icon={<ImageIcon className="h-7 w-7 text-amber-500 dark:text-amber-400" />}
                  title="No OCR slides extracted"
                  description="Visual OCR is automatically processed when uploading video recordings or presentation PDFs."
                />
              )}
            </div>
          </BlurFade>
        )}
      </div>

      {/* Delete Meeting Confirmation Popover */}
      <DeleteMeetingModal
        isOpen={showDeleteModal}
        meetingTitle={meeting?.title}
        meetingId={meetingId}
        onClose={() => {
          if (!isDeletingMeeting) setShowDeleteModal(false);
        }}
        onConfirm={handleDeleteMeeting}
        isDeleting={isDeletingMeeting}
      />
    </div>
  );
}
