"use client";

import { useEffect, useState, useCallback } from "react";
import { api, getErrorMessage } from "@/lib/api";
import { AdminHealth } from "@/types";
import { motion } from "motion/react";
import {
  HeartPulse,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Server,
  Database,
  Wifi,
  Cpu,
  MonitorSpeaker,
  CheckCircle2,
  AlertCircle,
  XCircle,
} from "lucide-react";

const COMPONENT_ICONS: Record<string, React.ReactNode> = {
  FastAPI: <Server size={20} />,
  PostgreSQL: <Database size={20} />,
  Redis: <Wifi size={20} />,
  "Celery Workers": <Cpu size={20} />,
  "GPU Worker": <MonitorSpeaker size={20} />,
};

const STATUS_ICON: Record<string, React.ReactNode> = {
  healthy: <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />,
  degraded: <AlertCircle size={18} className="text-amber-600 dark:text-amber-400" />,
  offline: <XCircle size={18} className="text-rose-600 dark:text-rose-400" />,
};

const STATUS_STYLES: Record<string, string> = {
  healthy: "border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.04] hover:border-emerald-500/40",
  degraded: "border-amber-500/30 dark:border-amber-500/20 bg-amber-500/[0.06] dark:bg-amber-500/[0.04] hover:border-amber-500/40",
  offline: "border-rose-500/30 dark:border-rose-500/20 bg-rose-500/[0.06] dark:bg-rose-500/[0.04] hover:border-rose-500/40",
};

export default function AdminHealthPage() {
  const [data, setData] = useState<AdminHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminHealth>("/admin/health");
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-rose-500 dark:text-rose-400 mb-3" />
        <p className="text-sm text-rose-500 dark:text-rose-400 mb-4">{error}</p>
        <button
          onClick={() => fetchHealth(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 text-xs font-semibold cursor-pointer transition-all"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Overall Status Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl shadow-sm"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${
                data?.overall_status === "healthy"
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : data?.overall_status === "degraded"
                  ? "border-amber-500/30 bg-amber-500/10"
                  : "border-rose-500/30 bg-rose-500/10"
              }`}
            >
              <HeartPulse
                size={28}
                className={
                  data?.overall_status === "healthy"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : data?.overall_status === "degraded"
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400"
                }
              />
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold text-[var(--text-primary)]">
                System Status
              </h2>
              <div className="flex items-center gap-2 mt-1">
                <div
                  className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                    data?.overall_status === "healthy"
                      ? "bg-emerald-500 dark:bg-emerald-400"
                      : data?.overall_status === "degraded"
                      ? "bg-amber-500 dark:bg-amber-400"
                      : "bg-rose-500 dark:bg-rose-400"
                  }`}
                />
                <span
                  className={`text-sm font-bold uppercase tracking-wider ${
                    data?.overall_status === "healthy"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : data?.overall_status === "degraded"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {data?.overall_status}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <p className="text-[10px] text-[var(--text-muted)] hidden sm:block">
              Last check:{" "}
              {data?.checked_at
                ? new Date(data.checked_at).toLocaleTimeString()
                : "—"}
            </p>
            <button
              onClick={() => fetchHealth(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-color)] text-[var(--text-secondary)] hover:border-amber-500/30 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/5 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <RefreshCw
                size={13}
                className={refreshing ? "animate-spin text-amber-500" : ""}
              />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>
      </motion.div>

      {/* Component Health Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data?.components.map((component, idx) => (
          <motion.div
            key={component.name}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.06 }}
            className={`rounded-2xl border p-5 transition-all flex flex-col justify-between shadow-sm ${
              STATUS_STYLES[component.status] || STATUS_STYLES.offline
            }`}
          >
            <div>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                      component.status === "healthy"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : component.status === "degraded"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        : "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {COMPONENT_ICONS[component.name] || <Server size={20} />}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {component.name}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {STATUS_ICON[component.status]}
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          component.status === "healthy"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : component.status === "degraded"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {component.status}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {component.latency_ms !== null && (
                <div className="mb-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-muted)] font-medium">Latency</span>
                    <span className="font-bold text-[var(--text-primary)] font-mono">
                      {component.latency_ms.toFixed(1)} ms
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.min((component.latency_ms / 500) * 100, 100)}%`,
                      }}
                      transition={{ duration: 0.5, delay: idx * 0.06 + 0.3 }}
                      className={`h-full rounded-full ${
                        component.latency_ms < 100
                          ? "bg-emerald-500"
                          : component.latency_ms < 300
                          ? "bg-amber-500"
                          : "bg-rose-500"
                      }`}
                    />
                  </div>
                </div>
              )}
            </div>

            {component.details && (
              <p
                title={component.details}
                className="text-[11px] text-[var(--text-muted)] mt-2 leading-relaxed break-words line-clamp-3"
              >
                {component.details}
              </p>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

