/**
 * components/speaker-insights/SpeakerCard.tsx
 * Individual speaker card with avatar, stats, sentiment badge and talk bar.
 */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckSquare, MessageSquare, Trophy } from "lucide-react";
import { SPEAKER_PALETTE, SENTIMENT_CONFIG } from "@/types/speaker-insights";
import type { EnrichedSpeaker } from "@/types/speaker-insights";

export interface SpeakerCardProps {
  readonly speaker: EnrichedSpeaker;
  readonly isTopSpeaker?: boolean;
}

export default function SpeakerCard({ speaker, isTopSpeaker = false }: SpeakerCardProps) {
  const pal = SPEAKER_PALETTE[speaker.color_index % SPEAKER_PALETTE.length];
  const sentCfg = SENTIMENT_CONFIG[speaker.sentiment];
  const pct = Math.min(100, Math.max(0, Math.round(speaker.talk_time_pct)));

  return (
    <Card className={cn(
      "group relative rounded-xl border bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
      isTopSpeaker ? "border-amber-200 bg-amber-50/20" : "border-slate-200 hover:border-slate-300"
    )}>
      {isTopSpeaker && (
        <div className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 shadow-sm" aria-label="Top speaker">
          <Trophy className="h-3 w-3 text-white" aria-hidden="true" />
        </div>
      )}

      <CardContent className="p-5">
        {/* Avatar + name + rank */}
        <div className="flex items-center gap-3 mb-4">
          <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-2 ring-offset-2 select-none", pal.bg, pal.text, pal.bg.replace("bg-", "ring-"))}>
            {speaker.initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-slate-900 truncate">{speaker.speaker}</p>
              <span className="text-[10px] font-mono text-slate-400">#{speaker.rank + 1}</span>
            </div>
            <Badge variant="outline" className={cn("mt-0.5 text-[10px] border rounded-full font-medium", sentCfg.badge)}>
              {sentCfg.label}
            </Badge>
          </div>
        </div>

        {/* Talk time bar */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-slate-500">Talk time</span>
            <span className="text-xs font-semibold text-slate-700 tabular-nums">{speaker.formatted_talk_time} · {pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={cn("h-full rounded-full transition-all duration-700", pal.bg.replace("-100", "-400"))}
              style={{ width: `${pct}%` }}
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Stat grid */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <p className="text-[10px] text-slate-400 mb-0.5">Words</p>
            <p className="text-sm font-bold text-slate-800 tabular-nums">{speaker.word_count.toLocaleString()}</p>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <p className="text-[10px] text-slate-400 mb-0.5">Chunks</p>
            <p className="text-sm font-bold text-slate-800 tabular-nums">{speaker.chunk_count}</p>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2 flex items-center gap-1.5">
            <CheckSquare className="h-3 w-3 text-emerald-500 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[10px] text-slate-400">Actions</p>
              <p className="text-sm font-bold text-slate-800">{speaker.action_count}</p>
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2 flex items-center gap-1.5">
            <MessageSquare className="h-3 w-3 text-amber-500 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[10px] text-slate-400">Decisions</p>
              <p className="text-sm font-bold text-slate-800">{speaker.decision_count}</p>
            </div>
          </div>
        </div>

        {/* Key points */}
        {speaker.key_points.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <p className="text-[10px] font-medium text-slate-400 mb-1.5 uppercase tracking-wide">Key points</p>
            <ul className="space-y-0.5">
              {speaker.key_points.slice(0, 2).map((kp, i) => (
                <li key={i} className="text-xs text-slate-600 leading-snug truncate">• {kp}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
