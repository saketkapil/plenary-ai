"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { api, getErrorMessage } from "@/lib/api";
import { AdminStats, AdminHealth } from "@/types";
import { StatCard } from "@/components/ui/stat-card";
import { motion } from "motion/react";
import {
  Users,
  Video,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Zap,
  Coins,
  Activity,
  Loader2,
  RefreshCw,
  Cpu,
  ArrowRight,
} from "lucide-react";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [health, setHealth] = useState<AdminHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [healthLoading, setHealthLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else if (!stats) setLoading(true);
    setError(null);
    setHealthLoading(true);

    // 1. Fetch platform stats (instant KPI load)
    const statsPromise = api.get<AdminStats>("/admin/stats")
      .then((res) => {
        setStats(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.warn("Failed to fetch stats:", err);
        return err;
      });

    // 2. Fetch system health diagnostics in parallel
    const healthPromise = api.get<AdminHealth>("/admin/health")
      .then((res) => {
        setHealth(res.data);
      })
      .catch((err) => {
        console.warn("Failed to fetch health:", err);
        return err;
      })
      .finally(() => {
        setHealthLoading(false);
      });

    try {
      const [statsErr, healthErr] = await Promise.all([statsPromise, healthPromise]);
      if (statsErr && healthErr && !stats) {
        setError(getErrorMessage(statsErr));
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [stats]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  if (error && !stats && !health) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-rose-400 mb-3" />
        <p className="text-sm text-rose-400 mb-4">{error}</p>
        <button
          onClick={() => fetchData(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 text-xs font-semibold cursor-pointer transition-all"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    return `${(seconds / 60).toFixed(1)}m`;
  };

  const quickLinks = [
    { href: "/admin/users", label: "User Directory", desc: `${stats?.total_users ?? 0} registered accounts`, icon: Users },
    { href: "/admin/meetings", label: "Meeting Explorer", desc: `${stats?.total_meetings ?? 0} platform sessions`, icon: Video },
    { href: "/admin/processing", label: "Queue & Workers", desc: `${stats?.total_queued ?? 0} queued · ${stats?.total_processing ?? 0} active`, icon: Cpu },
    { href: "/admin/ai-usage", label: "AI & Model Costs", desc: `$${(stats?.total_cost_usd ?? 0).toFixed(2)} estimated spend`, icon: Zap },
    { href: "/admin/health", label: "Live Diagnostics", desc: `${health?.overall_status?.toUpperCase() ?? "UNKNOWN"} status`, icon: Activity },
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar with Refresh */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-xl font-bold text-[var(--text-primary)]">Platform Overview</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">Live platform telemetry and service health</p>
        </div>
        <button
          onClick={() => fetchData(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-amber-500/10 hover:border-amber-500/30 text-xs text-[var(--text-secondary)] hover:text-amber-300 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : ""}`} />
          <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>

      {/* Primary KPI Stat Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={stats?.total_users ?? 0}
          animated
          variant="glow"
          icon={<Users size={18} />}
          description="Registered accounts"
        />
        <StatCard
          title="Total Meetings"
          value={stats?.total_meetings ?? 0}
          animated
          variant="glow"
          icon={<Video size={18} />}
          description="Uploaded sessions"
        />
        <StatCard
          title="Processed"
          value={stats?.total_processed ?? 0}
          animated
          variant="glow"
          icon={<CheckCircle2 size={18} />}
          description="Successfully completed"
        />
        <StatCard
          title="Failed"
          value={stats?.total_failed ?? 0}
          animated
          variant="glow"
          icon={<AlertTriangle size={18} />}
          description="Processing failures"
        />
      </div>

      {/* Secondary Row: Pipeline + AI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="In Queue"
          value={stats?.total_queued ?? 0}
          animated
          icon={<Clock size={18} />}
          description="Waiting for processing"
        />
        <StatCard
          title="Processing"
          value={stats?.total_processing ?? 0}
          animated
          icon={<Activity size={18} />}
          description="Active pipeline runs"
        />
        <StatCard
          title="AI Tokens Used"
          value={stats?.total_tokens_used ?? 0}
          animated
          icon={<Zap size={18} />}
          description="LLM token consumption"
        />
        <StatCard
          title="AI Cost"
          value={stats?.total_cost_usd ?? 0}
          animated
          prefix="$"
          icon={<Coins size={18} />}
          description="Estimated cost (USD)"
        />
      </div>

      {/* System Health Summary */}
      {(health || healthLoading) && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15 }}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-amber-400" />
              <h3 className="font-serif text-base font-bold text-[var(--text-primary)]">
                System Health Status
              </h3>
            </div>
            <Link
              href="/admin/health"
              className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors"
            >
              <span>Full Diagnostics</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {health ? (
              health.components.map((component) => (
                <div
                  key={component.name}
                  title={component.details || undefined}
                  className={`rounded-xl border p-3 transition-all ${
                    component.status === "healthy"
                      ? "border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/35"
                      : component.status === "degraded"
                      ? "border-amber-500/20 bg-amber-500/5 hover:border-amber-500/35"
                      : "border-rose-500/20 bg-rose-500/5 hover:border-rose-500/35"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {component.name}
                    </span>
                    <div
                      className={`w-2 h-2 rounded-full ${
                        component.status === "healthy"
                          ? "bg-emerald-400 shadow-sm shadow-emerald-400/50"
                          : component.status === "degraded"
                          ? "bg-amber-400 shadow-sm shadow-amber-400/50"
                          : "bg-rose-400 shadow-sm shadow-rose-400/50"
                      }`}
                    />
                  </div>
                  {component.latency_ms !== null && (
                    <p className="text-[10px] font-mono text-[var(--text-muted)]">
                      {component.latency_ms.toFixed(1)}ms latency
                    </p>
                  )}
                  {component.details && (
                    <p className="text-[10px] text-[var(--text-muted)] mt-0.5 line-clamp-1">
                      {component.details}
                    </p>
                  )}
                </div>
              ))
            ) : (
              ["FastAPI", "PostgreSQL", "Redis", "Celery", "GPU"].map((name) => (
                <div key={name} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]/40 p-3 animate-pulse">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[var(--text-muted)]">{name}</span>
                    <div className="w-2 h-2 rounded-full bg-amber-500/40" />
                  </div>
                  <div className="h-2 w-16 bg-[var(--border-color)] rounded" />
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {quickLinks.slice(0, 3).map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 hover:border-amber-500/30 hover:bg-amber-500/5 transition-all flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[var(--text-primary)] group-hover:text-amber-200 transition-colors">
                    {item.label}
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {item.desc}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all" />
            </Link>
          );
        })}
      </div>

      {/* Avg Processing Time */}
      {stats && stats.avg_processing_time_seconds > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.25 }}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl"
        >
          <h3 className="font-serif text-base font-bold text-[var(--text-primary)] mb-2">
            Pipeline Performance
          </h3>
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-3xl font-bold text-amber-400">
              {formatDuration(stats.avg_processing_time_seconds)}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              average processing time per meeting
            </span>
          </div>
        </motion.div>
      )}
    </div>
  );
}

