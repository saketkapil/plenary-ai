/**
 * components/speaker-insights/SpeakerCharts.tsx
 * Talk time pie + word count bar + sentiment bar charts using Recharts.
 */
"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PieChart, Pie, Cell, Tooltip as RTooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
} from "recharts";
import { SPEAKER_PALETTE, SENTIMENT_CONFIG } from "@/types/speaker-insights";
import type { EnrichedSpeaker } from "@/types/speaker-insights";

interface Props {
  readonly speakers: readonly EnrichedSpeaker[];
  readonly isLoading?: boolean;
}

// Custom tooltip
function ChartTip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; fill: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-medium text-slate-700 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.fill }} className="tabular-nums">{p.name}: {p.value}</p>
      ))}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function ChartSkeleton({ title: _title }: { title: string }) {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5"><Skeleton className="h-4 w-32" /></CardHeader>
      <CardContent className="px-5 pb-5"><Skeleton className="h-48 w-full rounded-lg" /></CardContent>
    </Card>
  );
}

export default function SpeakerCharts({ speakers, isLoading = false }: Props) {
  if (isLoading) return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartSkeleton title="Talk Time" />
      <ChartSkeleton title="Word Count" />
      <ChartSkeleton title="Sentiment" />
      <ChartSkeleton title="Actions" />
    </div>
  );

  if (speakers.length === 0) return null;

  // Data
  const talkData = speakers.map((s, i) => ({
    name: s.speaker,
    value: Math.round(s.talk_time_seconds),
    color: SPEAKER_PALETTE[i % SPEAKER_PALETTE.length].hex,
  }));
  const wordData = speakers.map((s) => ({ name: s.speaker, words: s.word_count }));
  const sentData = speakers.map((s) => ({
    name: s.speaker,
    color: SENTIMENT_CONFIG[s.sentiment].hex,
    pct: Math.round(s.talk_time_pct),
  }));
  const actionData = speakers.filter((s) => s.action_count > 0).map((s) => ({
    name: s.speaker,
    actions: s.action_count,
    decisions: s.decision_count,
  }));

  const TICK_STYLE = { fontSize: 11, fill: "#94a3b8" };
  const TRUNCATE = (v: string) => v.length > 10 ? v.slice(0, 9) + "…" : v;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Talk Time Pie */}
      <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-2 pt-5 px-5">
          <CardTitle className="text-sm font-semibold text-slate-900">Talk Time Distribution</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={talkData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} paddingAngle={2} label={({ name, percent }) => `${TRUNCATE(name)} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                {talkData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Pie>
              <RTooltip content={<ChartTip />} formatter={(v: number) => [`${v}s`, "Talk time"]} />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Word Count Bar */}
      <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-2 pt-5 px-5">
          <CardTitle className="text-sm font-semibold text-slate-900">Word Count per Speaker</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={wordData} margin={{ top: 0, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={TICK_STYLE} tickFormatter={TRUNCATE} />
              <YAxis tick={TICK_STYLE} />
              <RTooltip content={<ChartTip />} />
              <Bar dataKey="words" name="Words" radius={[4, 4, 0, 0]}>
                {wordData.map((_, i) => <Cell key={i} fill={SPEAKER_PALETTE[i % SPEAKER_PALETTE.length].hex} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Speaking % Bar */}
      <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-2 pt-5 px-5">
          <CardTitle className="text-sm font-semibold text-slate-900">Speaking Share (%)</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={sentData} margin={{ top: 0, right: 10, left: -10, bottom: 0 }} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={TICK_STYLE} unit="%" />
              <YAxis dataKey="name" type="category" tick={TICK_STYLE} tickFormatter={TRUNCATE} width={72} />
              <RTooltip content={<ChartTip />} />
              <Bar dataKey="pct" name="Talk %" radius={[0, 4, 4, 0]}>
                {sentData.map((d, i) => <Cell key={i} fill={SPEAKER_PALETTE[i % SPEAKER_PALETTE.length].hex} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Action Ownership */}
      {actionData.length > 0 && (
        <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardHeader className="pb-2 pt-5 px-5">
            <CardTitle className="text-sm font-semibold text-slate-900">Action &amp; Decision Ownership</CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={actionData} margin={{ top: 0, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={TICK_STYLE} tickFormatter={TRUNCATE} />
                <YAxis tick={TICK_STYLE} />
                <RTooltip content={<ChartTip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="actions" name="Actions" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="decisions" name="Decisions" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
