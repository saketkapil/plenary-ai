"use client";

import { useEffect, useState } from "react";
import { api, getErrorMessage } from "@/lib/api";
import { AdminAIUsage } from "@/types";
import { StatCard } from "@/components/ui/stat-card";
import { motion } from "motion/react";
import {
  Zap,
  Coins,
  Database,
  Target,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from "lucide-react";

export default function AdminAIUsagePage() {
  const [data, setData] = useState<AdminAIUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const res = await api.get<AdminAIUsage>("/admin/ai-usage");
        setData(res.data);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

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
      {/* Token + Cost + Cache Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Tokens"
          value={data?.total_tokens ?? 0}
          animated
          variant="glow"
          icon={<Zap size={18} />}
          description="LLM token consumption"
        />
        <StatCard
          title="Total Cost"
          value={data?.total_cost_usd ?? 0}
          animated
          prefix="$"
          variant="glow"
          icon={<Coins size={18} />}
          description="Estimated AI API cost"
        />
        <StatCard
          title="Cache Entries"
          value={data?.cache_total_entries ?? 0}
          animated
          icon={<Database size={18} />}
          description={`${data?.cache_hit_count ?? 0} hits / ${data?.cache_miss_count ?? 0} misses`}
        />
        <StatCard
          title="Cache Hit Rate"
          value={data?.cache_hit_rate ?? 0}
          animated
          suffix="%"
          icon={<Target size={18} />}
          description="Agent output cache efficiency"
        />
      </div>

      {/* Configured AI Models */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 backdrop-blur-xl"
      >
        <h2 className="font-serif text-lg font-bold text-[var(--text-primary)] mb-4">
          Configured AI Models
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data?.models?.map((model, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`rounded-xl border p-4 transition-all ${
                model.configured
                  ? "border-emerald-500/20 bg-emerald-500/[0.03] hover:border-emerald-500/30"
                  : "border-rose-500/20 bg-rose-500/[0.03] hover:border-rose-500/30"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                    {model.type}
                  </span>
                  <p className="text-sm font-bold text-[var(--text-primary)] mt-0.5 break-all">
                    {model.name}
                  </p>
                </div>
                {model.configured ? (
                  <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0 mt-1" />
                ) : (
                  <XCircle size={16} className="text-rose-400 flex-shrink-0 mt-1" />
                )}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">{model.description}</p>
              <div className="mt-2">
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                    model.configured
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                      : "bg-rose-500/10 text-rose-400 border-rose-500/25"
                  }`}
                >
                  {model.configured ? "Active" : "Not Configured"}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
