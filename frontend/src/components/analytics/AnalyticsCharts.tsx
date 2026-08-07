/**
 * components/analytics/AnalyticsCharts.tsx
 * Recharts charts: Sentiment bar · Risk pie · Timeline activity bar ·
 * Effectiveness gauge (radial) · Participation bar
 */
"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  PieChart, Pie, Cell, Legend, ResponsiveContainer,
  RadialBarChart, RadialBar,
} from "recharts";
import { CHART_COLORS, EFFECTIVENESS_CONFIG } from "@/types/analytics";
import type {
  SentimentDataPoint, RiskDistributionItem,
  TimelineActivityItem, AnalyticsKPIs,
} from "@/types/analytics";

interface Props {
  readonly sentimentData: readonly SentimentDataPoint[];
  readonly riskDistribution: readonly RiskDistributionItem[];
  readonly timelineActivity: readonly TimelineActivityItem[];
  readonly kpis: AnalyticsKPIs | undefined;
  readonly isLoading?: boolean;
}

function ChartSkeleton({ title }: { title: string }) {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <span className="text-sm font-semibold text-slate-900">{title}</span>
      </CardHeader>
      <CardContent className="px-5 pb-5"><Skeleton className="h-52 w-full rounded-lg" /></CardContent>
    </Card>
  );
}

function ChartTip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; fill?: string; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-medium text-slate-700 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.fill ?? p.color ?? "#64748b" }} className="tabular-nums">
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  );
}

const TICK = { fontSize: 11, fill: "#94a3b8" };
const TRUNC = (v: string) => v.length > 12 ? v.slice(0, 11) + "…" : v;

export default function AnalyticsCharts({
  sentimentData, riskDistribution, timelineActivity, kpis, isLoading = false,
}: Props) {
  // Spread readonly arrays into mutable copies for Recharts compatibility
  const mutableRiskDist = [...riskDistribution];
  const mutableTimeline = [...timelineActivity];
  const mutableSentiment = [...sentimentData];

  if (isLoading) return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {["Sentiment", "Risk Distribution", "Timeline Activity", "Effectiveness"].map((t) => (
        <ChartSkeleton key={t} title={t} />
      ))}
    </div>
  );

  const me = kpis?.meeting_effectiveness ?? "medium";
  const meCfg = EFFECTIVENESS_CONFIG[me] ?? EFFECTIVENESS_CONFIG.medium;
  const gaugeData = [{ name: "Effectiveness", value: meCfg.score, fill: meCfg.color }];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

      {/* Effectiveness Gauge */}
      <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-2 pt-5 px-5">
          <CardTitle className="text-sm font-semibold text-slate-900">Meeting Effectiveness</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 flex flex-col items-center">
          <ResponsiveContainer width="100%" height={200}>
            <RadialBarChart cx="50%" cy="55%" innerRadius="60%" outerRadius="90%" startAngle={180} endAngle={0} data={gaugeData}>
              <RadialBar dataKey="value" cornerRadius={8} background={{ fill: "#f1f5f9" }} />
              <RTooltip content={<ChartTip />} formatter={(v: number) => [`${v}%`, "Score"]} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="text-center -mt-8">
            <p className="text-3xl font-bold" style={{ color: meCfg.color }}>{meCfg.score}%</p>
            <p className="text-sm text-slate-500 mt-0.5">{meCfg.label} effectiveness</p>
          </div>
        </CardContent>
      </Card>

      {/* Risk Distribution Pie */}
      <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-2 pt-5 px-5">
          <CardTitle className="text-sm font-semibold text-slate-900">Risk Distribution</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {riskDistribution.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-sm text-slate-400">No risks identified</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={mutableRiskDist} dataKey="value" nameKey="name" cx="50%" cy="50%"
                  outerRadius={80} paddingAngle={3}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {mutableRiskDist.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <RTooltip content={<ChartTip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Sentiment per Speaker */}
      {mutableSentiment.length > 0 && (
        <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardHeader className="pb-2 pt-5 px-5">
            <CardTitle className="text-sm font-semibold text-slate-900">Sentiment by Speaker</CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={mutableSentiment} margin={{ top: 0, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={TICK} tickFormatter={TRUNC} />
                <YAxis tick={TICK} domain={[0, 100]} unit="%" />
                <RTooltip content={<ChartTip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="positive"  name="Positive"  fill={CHART_COLORS.emerald} stackId="s" radius={[0, 0, 0, 0]} />
                <Bar dataKey="neutral"   name="Neutral"   fill={CHART_COLORS.slate}   stackId="s" />
                <Bar dataKey="negative"  name="Negative"  fill={CHART_COLORS.rose}    stackId="s" />
                <Bar dataKey="mixed"     name="Mixed"     fill={CHART_COLORS.amber}   stackId="s" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Timeline Activity */}
      {mutableTimeline.length > 0 && (
        <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardHeader className="pb-2 pt-5 px-5">
            <CardTitle className="text-sm font-semibold text-slate-900">Timeline Activity</CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={mutableTimeline} margin={{ top: 0, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={TICK} tickFormatter={TRUNC} />
                <YAxis tick={TICK} />
                <RTooltip content={<ChartTip />} />
                <Bar dataKey="count" name="Events" radius={[4, 4, 0, 0]}>
                  {mutableTimeline.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
