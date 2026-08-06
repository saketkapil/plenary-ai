/**
 * components/speaker-insights/SpeakerStatistics.tsx
 * Overall stats row: Total Speakers · Avg Talk Time · Total Words · Actions · Balance
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Clock, FileText, CheckSquare, BarChart2 } from "lucide-react";
import { formatTalkTime } from "@/types/speaker-insights";
import type { SpeakerOverallStats } from "@/types/speaker-insights";

interface Props {
  readonly stats: SpeakerOverallStats | undefined;
  readonly isLoading?: boolean;
}

interface StatCardProps {
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  value: string | number;
  label: string;
  sublabel?: string;
}

function StatCard({ icon: Icon, iconBg, iconColor, value, label, sublabel }: StatCardProps) {
  return (
    <Card className="group rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className={cn("flex h-9 w-9 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105", iconBg)} aria-hidden="true">
            <Icon className={cn("h-[18px] w-[18px]", iconColor)} />
          </div>
          <span className={cn("text-2xl font-bold tabular-nums", (!value && value !== 0) ? "text-slate-400" : "text-slate-900")}>{value}</span>
        </div>
        <div className="mt-3">
          <p className="text-sm font-medium text-slate-700">{label}</p>
          {sublabel && <p className="mt-0.5 text-xs text-slate-400 truncate">{sublabel}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function Skeleton5() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Card key={i} className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-start justify-between"><Skeleton className="h-9 w-9 rounded-lg" /><Skeleton className="h-7 w-10" /></div>
            <div className="mt-3 space-y-1.5"><Skeleton className="h-4 w-24" /><Skeleton className="h-3 w-28" /></div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function SpeakerStatistics({ stats, isLoading = false }: Props) {
  if (isLoading) return <Skeleton5 />;
  if (!stats) return null;

  const BALANCE_LABELS: Record<string, string> = { balanced: "Balanced", unbalanced: "Unbalanced", dominated: "Dominated" };

  const cards: StatCardProps[] = [
    { icon: Users,       iconBg: "bg-indigo-50",  iconColor: "text-indigo-600",  value: stats.total_speakers,          label: "Total Speakers",        sublabel: stats.dominant_speaker ?? undefined },
    { icon: Clock,       iconBg: "bg-blue-50",    iconColor: "text-blue-600",    value: formatTalkTime(stats.avg_talk_time_seconds), label: "Avg Talk Time",  sublabel: "per speaker" },
    { icon: FileText,    iconBg: "bg-emerald-50", iconColor: "text-emerald-600", value: stats.total_words.toLocaleString(), label: "Total Words",     sublabel: "across all speakers" },
    { icon: CheckSquare, iconBg: "bg-amber-50",   iconColor: "text-amber-600",   value: stats.total_actions,            label: "Action Ownership",      sublabel: "items assigned" },
    { icon: BarChart2,   iconBg: "bg-violet-50",  iconColor: "text-violet-600",  value: BALANCE_LABELS[stats.participation_balance] ?? stats.participation_balance, label: "Participation",  sublabel: "balance rating" },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-label="Speaker statistics">
      {cards.map((c) => <StatCard key={c.label} {...c} />)}
    </div>
  );
}
