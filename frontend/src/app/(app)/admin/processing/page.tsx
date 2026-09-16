"use client";

import { useEffect, useState } from "react";
import { api, getErrorMessage } from "@/lib/api";
import { AdminProcessing } from "@/types";
import { StatCard } from "@/components/ui/stat-card";
import { motion } from "motion/react";
import {
  Clock,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Server,
  Inbox,
} from "lucide-react";

export default function AdminProcessingPage() {
  const [data, setData] = useState<AdminProcessing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminProcessing>("/admin/processing");
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const formatUptime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-rose-400 mb-3" />
        <p className="text-sm text-rose-400">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pipeline Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Queued"
          value={data?.queued_count ?? 0}
          animated
          variant="glow"
          icon={<Clock size={18} />}
          description="Waiting for worker"
        />
        <StatCard
          title="Processing"
          value={data?.processing_count ?? 0}
          animated
          variant="glow"
          icon={<Cpu size={18} />}
          description="Active pipeline runs"
        />
        <StatCard
          title="Completed"
          value={data?.completed_count ?? 0}
          animated
          icon={<CheckCircle2 size={18} />}
          description="Successfully processed"
        />
        <StatCard
          title="Failed"
          value={data?.failed_count ?? 0}
          animated
          icon={<AlertTriangle size={18} />}
          description={`${data?.retry_count ?? 0} with retries`}
        />
      </div>

      {/* Worker Status + Queue Length */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Workers */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg font-bold text-[var(--text-primary)]">
              Celery Workers
            </h2>
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {data?.total_workers ?? 0} online
            </span>
          </div>

          {data?.workers && data.workers.length > 0 ? (
            <div className="space-y-3">
              {data.workers.map((worker, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <Server size={14} className="text-emerald-400" />
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate max-w-[200px]">
                        {worker.hostname}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {worker.status}
                    </span>
                  </div>
                  <div className="flex gap-4 mt-2 text-[11px] text-[var(--text-muted)]">
                    <span>Uptime: {formatUptime(worker.uptime)}</span>
                    <span>Active: {worker.active_tasks}</span>
                    <span>Processed: {worker.processed_tasks}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <Server className="mx-auto h-8 w-8 text-[var(--text-muted)] mb-2" />
              <p className="text-sm text-[var(--text-secondary)]">No workers detected</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-1">
                Start the Celery worker to process meetings
              </p>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-[var(--border-color)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Inbox size={14} className="text-amber-400" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Queue Length
              </span>
            </div>
            <span className="text-lg font-bold text-amber-400 font-serif">
              {data?.queue_length ?? 0}
            </span>
          </div>
        </motion.div>

        {/* Recent Failures */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg font-bold text-[var(--text-primary)]">
              Recent Failures
            </h2>
            <button
              onClick={fetchData}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-amber-400 hover:bg-amber-500/10 transition-all cursor-pointer"
              title="Refresh"
            >
              <RefreshCw size={14} />
            </button>
          </div>

          {data?.recent_failures && data.recent_failures.length > 0 ? (
            <div className="space-y-2 max-h-[380px] overflow-y-auto">
              {data.recent_failures.map((failure) => (
                <div
                  key={failure.id}
                  className="rounded-xl border border-rose-500/15 bg-rose-500/[0.03] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {failure.title}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                        by {failure.owner_name}
                      </p>
                    </div>
                    {failure.retry_count > 0 && (
                      <span className="flex-shrink-0 inline-flex items-center gap-0.5 text-[10px] text-amber-400">
                        <RefreshCw size={9} /> {failure.retry_count}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] text-rose-400/80 break-words line-clamp-2">
                    {failure.error_message}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400/60 mb-2" />
              <p className="text-sm text-[var(--text-secondary)]">No recent failures</p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
