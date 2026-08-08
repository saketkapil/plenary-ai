/**
 * components/recommendations/MeetingScore.tsx
 *
 * Visual meeting score card with circular gauge and 5 sub-scores.
 * Pure presentation — no hooks.
 */

"use client";

import React, { memo } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Trophy, Users, Zap, Scale, ShieldCheck, CheckSquare2 } from "lucide-react";
import type { MeetingScore } from "@/types/recommendations";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MeetingScoreProps {
  readonly score: MeetingScore | undefined;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Circular gauge (SVG — no Recharts dependency)
// ---------------------------------------------------------------------------

function CircularGauge({
  value,
  color,
  size = 120,
}: {
  value: number;
  color: string;
  size?: number;
}) {
  const r = (size - 16) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (value / 100) * circumference;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-label={`Score: ${value}%`}
      role="img"
    >
      {/* Track */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="#f1f5f9"
        strokeWidth={10}
      />
      {/* Progress */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={10}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${cx} ${cy})`}
        style={{ transition: "stroke-dashoffset 0.7s ease" }}
      />
      {/* Value text */}
      <text
        x={cx}
        y={cy + 5}
        textAnchor="middle"
        fontSize={22}
        fontWeight={700}
        fill="#0f172a"
        aria-hidden="true"
      >
        {value}
      </text>
      <text
        x={cx}
        y={cy + 20}
        textAnchor="middle"
        fontSize={10}
        fill="#94a3b8"
        aria-hidden="true"
      >
        / 100
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Sub-score bar
// ---------------------------------------------------------------------------

interface SubScoreProps {
  readonly icon: React.ElementType;
  readonly label: string;
  readonly value: number;
  readonly color: string;
}

function SubScore({ icon: Icon, label, value, color }: SubScoreProps) {
  return (
    <div className="flex items-center gap-3">
      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      <span className="text-xs text-slate-500 w-28 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${value}%`, backgroundColor: color }}
          aria-hidden="true"
        />
      </div>
      <span className="text-xs font-semibold text-slate-700 tabular-nums w-8 text-right">
        {value}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function ScoreSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <Skeleton className="h-5 w-32" />
      </CardHeader>
      <CardContent className="px-5 pb-5 flex flex-col gap-5 sm:flex-row sm:items-center">
        <Skeleton className="h-[120px] w-[120px] rounded-full shrink-0 mx-auto sm:mx-0" />
        <div className="flex-1 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-3.5 w-3.5 rounded" />
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-1.5 flex-1 rounded-full" />
              <Skeleton className="h-3 w-8" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function MeetingScoreInner({ score, isLoading = false }: MeetingScoreProps) {
  if (isLoading) return <ScoreSkeleton />;
  if (!score) return null;

  const subScores: SubScoreProps[] = [
    { icon: Users,        label: "Participation",    value: score.participation,    color: "#6366f1" },
    { icon: Zap,          label: "Productivity",     value: score.productivity,     color: "#10b981" },
    { icon: Scale,        label: "Decision Quality", value: score.decision_quality, color: "#f59e0b" },
    { icon: ShieldCheck,  label: "Risk Score",       value: score.risk_score,       color: "#f43f5e" },
    { icon: CheckSquare2, label: "Completion",       value: score.completion,       color: "#0ea5e9" },
  ];

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          Meeting Score
          <span
            className={cn(
              "ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold",
              score.overall >= 80 ? "bg-emerald-50 text-emerald-700" :
              score.overall >= 65 ? "bg-indigo-50 text-indigo-700" :
              score.overall >= 45 ? "bg-amber-50 text-amber-700" :
              "bg-red-50 text-red-700"
            )}
          >
            {score.overall_label}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5 flex flex-col gap-5 sm:flex-row sm:items-center">
        {/* Gauge */}
        <div className="shrink-0 mx-auto sm:mx-0">
          <CircularGauge value={score.overall} color={score.overall_color} size={120} />
        </div>

        {/* Sub-scores */}
        <div className="flex-1 space-y-3" aria-label="Score breakdown">
          {subScores.map((s) => (
            <SubScore key={s.label} {...s} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const MeetingScore = memo(MeetingScoreInner);
MeetingScore.displayName = "MeetingScore";
export default MeetingScore;
