/**
 * components/analytics/AIQualityCard.tsx
 * AI quality metrics: confidence meter, outputs summary, sentiment, dominant speaker.
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, Lightbulb, CheckSquare, AlertTriangle, Star, User } from "lucide-react";
import { SENTIMENT_CONFIG } from "@/types/speaker-insights";
import type { AIQualityMetrics } from "@/types/analytics";

interface Props {
  readonly metrics: AIQualityMetrics | undefined;
  readonly isLoading?: boolean;
}

function ConfidenceMeter({ value }: { value: number }) {
  const color = value >= 80 ? "#10b981" : value >= 50 ? "#f59e0b" : "#ef4444";
  const label = value >= 80 ? "High" : value >= 50 ? "Medium" : "Low";
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs text-slate-500">AI Confidence</span>
        <span className="text-xs font-semibold tabular-nums" style={{ color }}>{value}% · {label}</span>
      </div>
      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value}%`, backgroundColor: color }} aria-hidden="true" />
      </div>
    </div>
  );
}

export default function AIQualityCard({ metrics, isLoading = false }: Props) {
  if (isLoading) return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-5"><Skeleton className="h-5 w-36" /></CardHeader>
      <CardContent className="px-5 pb-5 space-y-4">
        <Skeleton className="h-8 w-full rounded-lg" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between"><Skeleton className="h-4 w-32" /><Skeleton className="h-5 w-10 rounded-full" /></div>
        ))}
      </CardContent>
    </Card>
  );
  if (!metrics) return null;

  const sentCfg = metrics.overall_sentiment ? SENTIMENT_CONFIG[metrics.overall_sentiment] : null;

  const rows: { icon: React.ElementType; label: string; value: React.ReactNode; color: string }[] = [
    { icon: Lightbulb,    label: "Decisions",       value: metrics.total_decisions,        color: "text-amber-500" },
    { icon: CheckSquare,  label: "Action Items",     value: metrics.total_actions,          color: "text-emerald-500" },
    { icon: AlertTriangle,label: "Risks",            value: metrics.total_risks,            color: "text-rose-500" },
    { icon: Star,         label: "Recommendations",  value: metrics.total_recommendations,  color: "text-sky-500" },
  ];

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sparkles className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          AI Quality
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5 space-y-4">
        <ConfidenceMeter value={metrics.ai_confidence} />

        {/* Output counts */}
        <div className="space-y-0">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <r.icon className={cn("h-3.5 w-3.5 shrink-0", r.color)} aria-hidden="true" />
                {r.label}
              </div>
              <span className="text-sm font-bold text-slate-800 tabular-nums">{r.value}</span>
            </div>
          ))}
        </div>

        {/* Sentiment + dominant speaker */}
        <div className="space-y-2 pt-1">
          {sentCfg && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Overall Sentiment</span>
              <Badge variant="outline" className={cn("text-xs border rounded-full", sentCfg.badge)}>{sentCfg.label}</Badge>
            </div>
          )}
          {metrics.dominant_speaker && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Dominant Speaker</span>
              <div className="flex items-center gap-1.5">
                <User className="h-3 w-3 text-slate-400" aria-hidden="true" />
                <span className="text-xs font-medium text-slate-700 truncate max-w-[120px]">{metrics.dominant_speaker}</span>
              </div>
            </div>
          )}
        </div>

        {/* Partial warning */}
        {metrics.partial && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
            <p className="text-xs text-amber-700">⚠ Partial results — some agents did not complete</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
