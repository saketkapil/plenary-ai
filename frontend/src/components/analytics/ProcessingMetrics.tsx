/**
 * components/analytics/ProcessingMetrics.tsx
 * Pipeline processing info: language, duration, status, capabilities, errors.
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Cpu, CheckCircle2, XCircle, Globe, Clock, FileText, Zap } from "lucide-react";
import { formatDuration } from "@/types/intelligence";
import type { ProcessingMetrics as Metrics } from "@/types/analytics";

interface Props {
  readonly metrics: Metrics | undefined;
  readonly isLoading?: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  embedding_complete: "bg-emerald-50 text-emerald-700 border-emerald-200",
  summary_ready:      "bg-emerald-50 text-emerald-700 border-emerald-200",
  completed:          "bg-blue-50 text-blue-700 border-blue-200",
  processing:         "bg-amber-50 text-amber-700 border-amber-200",
  failed:             "bg-red-50 text-red-700 border-red-200",
};

const CAP_LABELS: Record<string, string> = {
  summarizer:      "Summarizer",
  action_item:     "Action Items",
  decision:        "Decisions",
  risk:            "Risks",
  qa:              "Q&A",
  follow_up:       "Follow-up",
  insights:        "Insights",
  recommendations: "Recommendations",
};

export default function ProcessingMetrics({ metrics, isLoading = false }: Props) {
  if (isLoading) return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-5"><Skeleton className="h-5 w-40" /></CardHeader>
      <CardContent className="px-5 pb-5 space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between"><Skeleton className="h-4 w-32" /><Skeleton className="h-5 w-24 rounded-full" /></div>
        ))}
      </CardContent>
    </Card>
  );
  if (!metrics) return null;

  const statusKey = metrics.status.toLowerCase().replace(" ", "_");
  const statusCls = STATUS_BADGE[statusKey] ?? "bg-slate-50 text-slate-600 border-slate-200";
  const statusLabel = metrics.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const rows: { icon: React.ElementType; label: string; value: React.ReactNode }[] = [
    { icon: Globe,    label: "Language",          value: metrics.language?.toUpperCase() ?? "—" },
    { icon: Clock,    label: "Duration",           value: metrics.duration_seconds ? formatDuration(metrics.duration_seconds) : "—" },
    { icon: FileText, label: "Transcript Length",  value: metrics.transcript_length > 0 ? `${metrics.transcript_length.toLocaleString()} chars` : "—" },
    {
      icon: Zap, label: "Pipeline Status",
      value: <Badge variant="outline" className={cn("text-xs border rounded-full", statusCls)}>{statusLabel}</Badge>,
    },
    {
      icon: CheckCircle2, label: "Partial Results",
      value: metrics.partial
        ? <Badge variant="outline" className="text-xs border rounded-full bg-amber-50 text-amber-700 border-amber-200">Partial</Badge>
        : <Badge variant="outline" className="text-xs border rounded-full bg-emerald-50 text-emerald-700 border-emerald-200">Complete</Badge>,
    },
  ];

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Cpu className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          Processing Metrics
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5 space-y-0">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between py-2.5 border-b border-slate-100 last:border-0 gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <r.icon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              {r.label}
            </div>
            <span className="text-xs font-medium text-slate-700 text-right">{r.value}</span>
          </div>
        ))}

        {/* Capabilities run */}
        <div className="pt-3">
          <p className="text-xs font-medium text-slate-500 mb-2">Capabilities Run</p>
          <div className="flex flex-wrap gap-1.5">
            {metrics.capabilities_run.map((cap) => (
              <Badge key={cap} variant="outline" className="text-[10px] border rounded-full bg-indigo-50 text-indigo-700 border-indigo-200">
                {CAP_LABELS[cap] ?? cap}
              </Badge>
            ))}
          </div>
        </div>

        {/* Errors */}
        {metrics.errors_count > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2">
            <XCircle className="h-4 w-4 text-red-500 shrink-0" aria-hidden="true" />
            <p className="text-xs text-red-700">{metrics.errors_count} agent error{metrics.errors_count !== 1 ? "s" : ""} during pipeline</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
