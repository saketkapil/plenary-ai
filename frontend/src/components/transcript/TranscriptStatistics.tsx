/**
 * components/transcript/TranscriptStatistics.tsx
 *
 * Overview stat cards for the transcript viewer.
 * Mirrors the IntelligenceOverview card style — minimal, enterprise-grade.
 *
 * Displays:
 *   Total Speakers | Total Segments | Total Words | Duration | Language
 *   Per-speaker breakdown with talk-time bar charts
 */

import React from "react";
import {
  Users,
  AlignLeft,
  Type,
  Clock,
  Globe,
  Mic,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import SpeakerBadge from "./SpeakerBadge";
import { formatDuration, SPEAKER_COLORS } from "@/types/transcript";
import type { TranscriptStats, SpeakerStat } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptStatisticsProps {
  readonly stats: TranscriptStats | undefined;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// StatCard — individual KPI card
// ---------------------------------------------------------------------------

interface StatCardProps {
  readonly icon: React.ReactNode;
  readonly value: string | number;
  readonly label: string;
  readonly iconBg: string;
}

function StatCard({ icon, value, label, iconBg }: StatCardProps) {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardContent className="flex items-center gap-3 px-4 py-3.5">
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            iconBg
          )}
          aria-hidden="true"
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xl font-bold text-slate-900 leading-tight tabular-nums">
            {value}
          </p>
          <p className="text-xs text-slate-500 truncate">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// SpeakerRow — per-speaker breakdown with bar chart
// ---------------------------------------------------------------------------

function SpeakerRow({ stat, maxWords }: { stat: SpeakerStat; maxWords: number }) {
  const color = SPEAKER_COLORS[stat.color_index % SPEAKER_COLORS.length];
  const pct = maxWords > 0 ? (stat.word_count / maxWords) * 100 : 0;

  return (
    <div className="flex items-center gap-3">
      <SpeakerBadge
        label={stat.speaker_label}
        initials={stat.initials}
        colorIndex={stat.color_index}
        size="sm"
        showName={true}
        className="w-28 shrink-0"
      />

      {/* Bar + stats */}
      <div className="flex flex-1 items-center gap-2 min-w-0">
        <div
          className="h-2 rounded-full bg-slate-100 flex-1 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className={cn("h-full rounded-full transition-all duration-500", color.bg)}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-slate-500 w-20 text-right">
          {stat.word_count.toLocaleString()} words
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums w-10 text-center",
            color.bg,
            color.text
          )}
        >
          {stat.talk_time_pct}%
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function StatisticsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i} className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <CardContent className="flex items-center gap-3 px-4 py-3.5">
              <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-5 w-10" />
                <Skeleton className="h-3 w-16" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <CardContent className="px-4 py-4 space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-2 flex-1 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function TranscriptStatistics({
  stats,
  isLoading = false,
}: TranscriptStatisticsProps) {
  if (isLoading) return <StatisticsSkeleton />;
  if (!stats) return null;

  const language = stats.language
    ? stats.language.toUpperCase()
    : "—";

  const maxWords = Math.max(...stats.speakers.map((s) => s.word_count), 1);

  return (
    <div className="space-y-3" aria-label="Transcript statistics">
      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          icon={<Users className="h-4.5 w-4.5 text-indigo-600" />}
          value={stats.total_speakers}
          label="Speakers"
          iconBg="bg-indigo-50"
        />
        <StatCard
          icon={<AlignLeft className="h-4.5 w-4.5 text-violet-600" />}
          value={stats.total_segments.toLocaleString()}
          label="Segments"
          iconBg="bg-violet-50"
        />
        <StatCard
          icon={<Type className="h-4.5 w-4.5 text-emerald-600" />}
          value={stats.total_words.toLocaleString()}
          label="Words"
          iconBg="bg-emerald-50"
        />
        <StatCard
          icon={<Clock className="h-4.5 w-4.5 text-amber-600" />}
          value={formatDuration(stats.duration_seconds)}
          label="Duration"
          iconBg="bg-amber-50"
        />
        <StatCard
          icon={<Globe className="h-4.5 w-4.5 text-sky-600" />}
          value={language}
          label="Language"
          iconBg="bg-sky-50"
        />
      </div>

      {/* Per-speaker breakdown */}
      {stats.speakers.length > 0 && (
        <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="px-4 py-4">
            <div className="mb-3 flex items-center gap-2">
              <Mic className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Speaker breakdown
              </p>
            </div>
            <div className="space-y-2.5">
              {stats.speakers.map((spk) => (
                <SpeakerRow
                  key={spk.speaker_label}
                  stat={spk}
                  maxWords={maxWords}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
