/**
 * components/recommendations/RiskSummary.tsx
 *
 * Grid of risk cards with severity badges, category chips, description
 * and mitigation text. Sorted by severity (critical → low).
 * Pure presentation — no hooks.
 */

"use client";

import React, { memo } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ShieldAlert,
  AlertTriangle,
  User,
  Wrench,
} from "lucide-react";
import { SEVERITY_STYLES } from "@/types/intelligence";
import type { RiskItem, Severity } from "@/types/recommendations";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RiskSummaryProps {
  readonly risks: readonly RiskItem[];
  readonly criticalCount: number;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Severity rank for sort
// ---------------------------------------------------------------------------

const SEV_RANK: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const SEV_LABELS: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

// ---------------------------------------------------------------------------
// Single risk card
// ---------------------------------------------------------------------------

interface RiskCardProps {
  readonly risk: RiskItem;
  readonly index: number;
}

function RiskCard({ risk, index }: RiskCardProps) {
  const severityStyle = SEVERITY_STYLES[risk.severity];

  return (
    <article
      className={cn(
        "relative flex flex-col gap-2.5 rounded-xl border bg-white p-4 shadow-sm",
        "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
        risk.severity === "critical"
          ? "border-red-200 bg-red-50/20"
          : "border-slate-200 hover:border-slate-300"
      )}
      aria-label={`Risk ${index + 1}: ${risk.description.slice(0, 60)}`}
    >
      {/* Severity strip */}
      <div
        className={cn(
          "absolute left-0 top-3 bottom-3 w-0.5 rounded-full",
          risk.severity === "critical" ? "bg-red-500" :
          risk.severity === "high" ? "bg-orange-500" :
          risk.severity === "medium" ? "bg-amber-400" : "bg-emerald-400"
        )}
        aria-hidden="true"
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 pl-2">
        <Badge
          variant="outline"
          className={cn(
            "rounded-full border text-[10px] font-semibold px-2 py-0.5",
            severityStyle
          )}
        >
          {SEV_LABELS[risk.severity]}
        </Badge>
        <span className="text-[10px] font-mono text-slate-400 capitalize">
          {risk.risk_type.replace(/_/g, " ")}
        </span>
      </div>

      {/* Description */}
      <p className="pl-2 text-sm leading-relaxed text-slate-700">
        {risk.description}
      </p>

      {/* Mitigation */}
      {risk.mitigation && (
        <div className="pl-2 flex items-start gap-1.5">
          <Wrench className="h-3 w-3 shrink-0 text-indigo-400 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-slate-500 leading-snug">{risk.mitigation}</p>
        </div>
      )}

      {/* Owner */}
      {risk.owner && (
        <div className="pl-2 flex items-center gap-1.5 text-xs text-slate-400">
          <User className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{risk.owner}</span>
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function RiskSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="px-5 pb-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-slate-100 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-3 w-3/4" />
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

function RiskSummaryInner({
  risks,
  criticalCount,
  isLoading = false,
}: RiskSummaryProps) {
  if (isLoading) return <RiskSkeleton />;
  if (risks.length === 0) return null;

  const sorted = [...risks].sort(
    (a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]
  );

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldAlert className="h-4 w-4 text-red-500" aria-hidden="true" />
          Risk Summary
          <span className="ml-1 text-xs font-normal text-slate-400">
            ({risks.length} identified)
          </span>
          {criticalCount > 0 && (
            <span className="ml-auto flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {criticalCount} critical
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5">
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          role="list"
          aria-label="Risk list"
        >
          {sorted.map((risk, i) => (
            <div key={i} role="listitem">
              <RiskCard risk={risk} index={i} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const RiskSummary = memo(RiskSummaryInner);
RiskSummary.displayName = "RiskSummary";
export default RiskSummary;
