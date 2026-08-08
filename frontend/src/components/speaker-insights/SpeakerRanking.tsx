/**
 * components/speaker-insights/SpeakerRanking.tsx
 * Top-5 ranking strips: Top Speaker, Most Active, Most Positive, Most Tasks, Longest
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Trophy, Zap, Smile, CheckSquare, Timer } from "lucide-react";
import { SPEAKER_PALETTE, SENTIMENT_CONFIG } from "@/types/speaker-insights";
import type { EnrichedSpeaker } from "@/types/speaker-insights";

interface Props {
  readonly speakers: readonly EnrichedSpeaker[];
  readonly isLoading?: boolean;
}

interface RankRowProps {
  label: string;
  icon: React.ElementType;
  iconColor: string;
  speaker: EnrichedSpeaker | undefined;
  value: string;
}

function Avatar({ speaker }: { speaker: EnrichedSpeaker }) {
  const pal = SPEAKER_PALETTE[speaker.color_index % SPEAKER_PALETTE.length];
  return (
    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2 ring-white", pal.bg, pal.text)}>
      {speaker.initials}
    </span>
  );
}

function RankRow({ label, icon: Icon, iconColor, speaker, value }: RankRowProps) {
  if (!speaker) return null;
  const sentCfg = SENTIMENT_CONFIG[speaker.sentiment];
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className={cn("h-4 w-4 shrink-0", iconColor)} aria-hidden="true" />
        <span className="text-xs font-medium text-slate-500 w-24 shrink-0">{label}</span>
        <Avatar speaker={speaker} />
        <span className="text-sm font-semibold text-slate-800 truncate">{speaker.speaker}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Badge variant="outline" className={cn("text-xs border rounded-full", sentCfg.badge)}>{sentCfg.label}</Badge>
        <span className="text-xs font-semibold text-slate-600 tabular-nums">{value}</span>
      </div>
    </div>
  );
}

function RankSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-5"><Skeleton className="h-5 w-32" /></CardHeader>
      <CardContent className="px-5 pb-5 space-y-3">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-4 w-4 rounded" /><Skeleton className="h-4 w-20" /><Skeleton className="h-8 w-8 rounded-full" /><Skeleton className="h-4 w-24" /><Skeleton className="h-5 w-12 rounded-full ml-auto" /></div>)}
      </CardContent>
    </Card>
  );
}

export default function SpeakerRanking({ speakers, isLoading = false }: Props) {
  if (isLoading) return <RankSkeleton />;
  if (speakers.length === 0) return null;

  const byTalk   = [...speakers].sort((a, b) => b.talk_time_seconds - a.talk_time_seconds)[0];
  const byWords  = [...speakers].sort((a, b) => b.word_count - a.word_count)[0];
  const byPos    = speakers.find((s) => s.sentiment === "positive") ?? [...speakers].sort((a, b) => a.sentiment.localeCompare(b.sentiment))[0];
  const byAction = [...speakers].sort((a, b) => b.action_count - a.action_count)[0];
  const byDur    = [...speakers].sort((a, b) => b.talk_time_seconds - a.talk_time_seconds)[0];

  const rows: RankRowProps[] = [
    { label: "Top Speaker",    icon: Trophy,     iconColor: "text-amber-500",   speaker: byTalk,   value: byTalk?.formatted_talk_time ?? "" },
    { label: "Most Active",    icon: Zap,        iconColor: "text-indigo-500",  speaker: byWords,  value: `${byWords?.word_count.toLocaleString() ?? 0} words` },
    { label: "Most Positive",  icon: Smile,      iconColor: "text-emerald-500", speaker: byPos,    value: byPos?.sentiment ?? "" },
    { label: "Most Tasks",     icon: CheckSquare,iconColor: "text-blue-500",    speaker: byAction, value: `${byAction?.action_count ?? 0} tasks` },
    { label: "Longest",        icon: Timer,      iconColor: "text-violet-500",  speaker: byDur,    value: byDur?.formatted_talk_time ?? "" },
  ];

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          Speaker Rankings
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-4">
        {rows.map((r) => <RankRow key={r.label} {...r} />)}
      </CardContent>
    </Card>
  );
}
