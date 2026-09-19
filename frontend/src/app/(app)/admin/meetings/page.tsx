"use client";

import { useEffect, useState, useCallback } from "react";
import { api, getErrorMessage } from "@/lib/api";
import { AdminMeeting, AdminMeetingsResponse } from "@/types";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Video,
  Loader2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Clock,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const STATUS_STYLES: Record<string, string> = {
  uploaded: "bg-blue-500/10 text-blue-400 border-blue-500/25",
  queued: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  processing: "bg-purple-500/10 text-purple-400 border-purple-500/25",
  transcribed: "bg-cyan-500/10 text-cyan-400 border-cyan-500/25",
  diarized: "bg-teal-500/10 text-teal-400 border-teal-500/25",
  ocr_complete: "bg-indigo-500/10 text-indigo-400 border-indigo-500/25",
  completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  embedding_complete: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  summary_ready: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  failed: "bg-rose-500/10 text-rose-400 border-rose-500/25",
};

export default function AdminMeetingsPage() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams?.get("status") || "";

  const [data, setData] = useState<AdminMeetingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const [deleteModal, setDeleteModal] = useState<AdminMeeting | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const urlStatus = searchParams?.get("status");
    if (urlStatus !== null && urlStatus !== undefined && urlStatus !== statusFilter) {
      setStatusFilter(urlStatus);
      setPage(1);
    }
  }, [searchParams]);

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (search) params.q = search;
      if (statusFilter) params.status = statusFilter;
      const res = await api.get<AdminMeetingsResponse>("/admin/meetings", { params });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  const handleDeleteMeeting = async (meetingId: number) => {
    setDeleting(true);
    setError(null);
    try {
      await api.delete(`/admin/meetings/${meetingId}`);
      setSuccessMsg("Meeting permanently deleted.");
      setTimeout(() => setSuccessMsg(null), 3500);
      setDeleteModal(null);
      fetchMeetings();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchMeetings();
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDuration = (secs: number | null) => {
    if (!secs) return "—";
    const m = Math.floor(secs / 60);
    const s = Math.round(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return "—";
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const statusOptions = [
    { value: "", label: "All" },
    { value: "uploaded", label: "Uploaded" },
    { value: "queued", label: "Queued" },
    { value: "processing", label: "Processing" },
    { value: "completed", label: "Completed" },
    { value: "summary_ready", label: "Summary Ready" },
    { value: "failed", label: "Failed" },
  ];

  return (
    <div className="space-y-5">
      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <Input
            type="text"
            placeholder="Search by meeting title or owner..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 text-[var(--text-primary)]"
          />
        </form>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {statusOptions.map((opt) => (
            <button
              key={opt.value || "all"}
              onClick={() => {
                setStatusFilter(opt.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap cursor-pointer shadow-sm ${
                statusFilter === opt.value
                  ? "bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/50 shadow-amber-500/10 font-bold"
                  : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-amber-500/40 hover:text-[var(--text-primary)] hover:bg-amber-500/5"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between shadow-sm"
        >
          <span>✓ {successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-300">
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-400 flex-shrink-0" />
          <p className="text-sm text-rose-400">{error}</p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-7 w-7 text-amber-500 animate-spin" />
        </div>
      )}

      {/* Meetings Table */}
      {!loading && data && (
        <>
          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-color)] bg-[var(--bg-input)]/50">
                    <th className="text-left px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Title</th>
                    <th className="text-left px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Owner</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Status</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Duration</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Size</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">AI Data</th>
                    <th className="text-left px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Created</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.meetings.map((mtg, idx) => (
                    <motion.tr
                      key={mtg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.03 }}
                      className="border-b border-[var(--border-color)] hover:bg-amber-500/[0.03] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="max-w-[200px]">
                          <p className="font-semibold text-[var(--text-primary)] truncate">{mtg.title}</p>
                          {mtg.retry_count > 0 && (
                            <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] text-amber-400">
                              <RefreshCw size={10} /> {mtg.retry_count} retries
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="max-w-[160px]">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{mtg.owner_name}</p>
                          <p className="text-[10px] text-[var(--text-muted)] truncate">{mtg.owner_email}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                            STATUS_STYLES[mtg.status] || "bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]"
                          }`}
                        >
                          {mtg.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} className="text-[var(--text-muted)]" />
                          {formatDuration(mtg.duration)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-[var(--text-muted)]">
                        {formatFileSize(mtg.file_size)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <span
                            title="Transcript"
                            className={`w-5 h-5 rounded flex items-center justify-center text-[10px] ${
                              mtg.has_transcript ? "bg-emerald-500/15 text-emerald-400" : "bg-[var(--bg-input)] text-[var(--text-muted)]"
                            }`}
                          >
                            <FileText size={11} />
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)] text-xs">
                        {formatDate(mtg.created_at)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/meetings/${mtg.id}?from=admin`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-color)] text-[var(--text-secondary)] hover:border-amber-500/30 hover:text-amber-400 hover:bg-amber-500/5 transition-all"
                          >
                            <ExternalLink size={11} />
                            Open
                          </Link>
                          <button
                            onClick={() => setDeleteModal(mtg)}
                            title="Delete Meeting"
                            className="p-1 rounded-lg text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-all cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.meetings.length === 0 && (
              <div className="py-16 text-center">
                <Video className="mx-auto h-10 w-10 text-[var(--text-muted)] mb-3" />
                <p className="text-sm text-[var(--text-secondary)]">No meetings found</p>
              </div>
            )}
          </div>

          {/* Pagination */}
          {data.total_pages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-[var(--text-muted)]">
                Showing {(page - 1) * 20 + 1}–{Math.min(page * 20, data.total)} of {data.total} meetings
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="border-[var(--border-color)] text-[var(--text-secondary)]"
                >
                  <ChevronLeft size={14} />
                </Button>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {page} / {data.total_pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage(page + 1)}
                  className="border-[var(--border-color)] text-[var(--text-secondary)]"
                >
                  <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Delete Meeting Confirmation Modal */}
      <AnimatePresence>
        {deleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deleting) setDeleteModal(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-rose-950/40 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex-shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-[var(--text-primary)]">
                    Delete Meeting
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">Permanent, irreversible action</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-rose-500/20 bg-rose-500/5 text-xs text-[var(--text-secondary)] leading-relaxed space-y-1.5">
                <p>
                  Are you sure you want to delete{" "}
                  <strong className="text-[var(--text-primary)]">&ldquo;{deleteModal.title}&rdquo;</strong>?
                </p>
                <p className="text-rose-600 dark:text-rose-400 font-medium">
                  ⚠️ This will permanently remove all transcript chunks, speaker turns, action items, OCR slides, and audio recordings for this meeting.
                </p>
              </div>

              <div className="flex gap-2.5 pt-2">
                <Button
                  onClick={() => setDeleteModal(null)}
                  disabled={deleting}
                  variant="outline"
                  className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-input)]"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleDeleteMeeting(deleteModal.id)}
                  disabled={deleting}
                  className="flex-1 bg-gradient-to-r from-rose-700 to-red-800 hover:from-rose-800 hover:to-red-900 text-white font-semibold shadow-lg shadow-rose-950/40 border border-rose-500/40"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete Permanently
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
