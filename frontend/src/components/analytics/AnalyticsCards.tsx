/**
 * components/analytics/AnalyticsCards.tsx
 * Top KPI cards: Effectiveness · Participation · Risk · AI Confidence ·
 * Decisions · Actions · Recommendations · Risks
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, Users, AlertTriangle, Cpu,
  Lightbulb, CheckSquare, Star, ShieldAlert,
} from "lucide-react";
import { EFFECTIVENESS_CONFIG } from "@/types/analytics";
import type { AnalyticsKPIs } from "@/types/analytics";

interface Props {
  readonly kpis: AnalyticsKPIs | undefined;
  readonly isLoading?: boolean;
}

interface KpiCardProps {
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  gradient: string;
  label: string;
  value: string | number;
  sublabel?: string;
  badge?: { text: string; cls: string } | null;
}

function KpiCard({ icon: Icon, iconBg, iconColor, gradient, label, value, sublabel, badge }: KpiCardProps) {
  return (
    <Card className={cn(
      "group relative overflow-hidden rounded-xl border border-white/20 shadow-sm",
      "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
      gradient
    )}>
      <div className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full opacity-10 blur-xl bg-white" aria-hidden="true" />
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <p className="text-xs font-medium text-white/70">{label}</p>
            <p className="text-2xl font-bold tabular-nums text-white">{value}</p>
            {sublabel && <p className="text-[10px] text-white/60 mt-0.5 truncate">{sublabel}</p>}
            {badge && (
              <Badge variant="outline" className={cn("mt-1 w-fit text-[10px] border rounded-full", badge.cls)}>
                {badge.text}
              </Badge>
            )}
          </div>
          <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", iconBg)}>
            <Icon className={cn("h-5 w-5", iconColor)} aria-hidden="true" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <Card key={i} className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-2 flex-1"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-12" /></div>
              <Skeleton className="h-10 w-10 rounded-xl" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function AnalyticsCards({ kpis, isLoading = false }: Props) {
  if (isLoading) return <SkeletonGrid />;
  if (!kpis) return null;

  const me = kpis.meeting_effectiveness ?? "medium";
  const meCfg = EFFECTIVENESS_CONFIG[me] ?? EFFECTIVENESS_CONFIG.medium;
  const riskCfg = {
    critical: { g: "bg-gradient-to-br from-red-500 to-red-600",     ib: "bg-white/20", ic: "text-white" },
    high:     { g: "bg-gradient-to-br from-orange-500 to-orange-600",ib: "bg-white/20", ic: "text-white" },
    medium:   { g: "bg-gradient-to-br from-amber-500 to-amber-600",  ib: "bg-white/20", ic: "text-white" },
    low:      { g: "bg-gradient-to-br from-emerald-500 to-emerald-600",ib:"bg-white/20", ic: "text-white" },
  }[kpis.risk_level] ?? { g: "bg-gradient-to-br from-slate-500 to-slate-600", ib: "bg-white/20", ic: "text-white" };

  const confColor = kpis.ai_confidence >= 80 ? "from-emerald-500 to-emerald-600"
    : kpis.ai_confidence >= 50 ? "from-amber-500 to-amber-600"
    : "from-red-500 to-red-600";

  const cards: KpiCardProps[] = [
    {
      icon: TrendingUp, label: "Meeting Effectiveness",
      value: meCfg.label, sublabel: "AI-assessed quality",
      gradient: `bg-gradient-to-br from-indigo-500 to-indigo-600`,
      iconBg: "bg-white/20", iconColor: "text-white",
      badge: null,
    },
    {
      icon: Users, label: "Participation Score",
      value: `${kpis.participation_score}%`, sublabel: "Speaker balance",
      gradient: "bg-gradient-to-br from-violet-500 to-violet-600",
      iconBg: "bg-white/20", iconColor: "text-white", badge: null,
    },
    {
      icon: ShieldAlert, label: "Risk Level",
      value: (kpis.risk_level.charAt(0).toUpperCase() + kpis.risk_level.slice(1)),
      sublabel: `${kpis.risk_count} risk${kpis.risk_count !== 1 ? "s" : ""} identified`,
      gradient: riskCfg.g, iconBg: riskCfg.ib, iconColor: riskCfg.ic, badge: null,
    },
    {
      icon: Cpu, label: "AI Confidence",
      value: `${kpis.ai_confidence}%`, sublabel: "Pipeline quality",
      gradient: `bg-gradient-to-br ${confColor}`,
      iconBg: "bg-white/20", iconColor: "text-white", badge: null,
    },
    {
      icon: Lightbulb, label: "Decisions",
      value: kpis.decision_count, sublabel: "decisions recorded",
      gradient: "bg-gradient-to-br from-amber-500 to-amber-600",
      iconBg: "bg-white/20", iconColor: "text-white", badge: null,
    },
    {
      icon: CheckSquare, label: "Action Items",
      value: kpis.action_count, sublabel: "items assigned",
      gradient: "bg-gradient-to-br from-emerald-500 to-emerald-600",
      iconBg: "bg-white/20", iconColor: "text-white", badge: null,
    },
    {
      icon: AlertTriangle, label: "Risks",
      value: kpis.risk_count, sublabel: "risks detected",
      gradient: "bg-gradient-to-br from-rose-500 to-rose-600",
      iconBg: "bg-white/20", iconColor: "text-white", badge: null,
    },
    {
      icon: Star, label: "Recommendations",
      value: kpis.recommendation_count, sublabel: "AI suggestions",
      gradient: "bg-gradient-to-br from-sky-500 to-sky-600",
      iconBg: "bg-white/20", iconColor: "text-white", badge: null,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4" aria-label="Analytics KPIs">
      {cards.map((c) => <KpiCard key={c.label} {...c} />)}
    </div>
  );
}
