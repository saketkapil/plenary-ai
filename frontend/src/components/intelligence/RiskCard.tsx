/**
 * components/intelligence/RiskCard.tsx
 *
 * Renders all AI-detected risks with severity-first visual communication.
 * Critical and high severity risks are immediately visually prominent.
 *
 * Features:
 *   - Severity badge (Critical → red, High → orange, Medium → amber, Low → green)
 *   - Risk type label
 *   - Mitigation suggestion (when available)
 *   - Owner attribution (when available)
 *   - Critical count summary banner
 *   - Loading skeleton, error state, empty state
 *
 * Presentation-only: receives all data via props.
 */

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  ShieldAlert,
  AlertCircle,
  FileX,
  User,
  Lightbulb,
  OctagonAlert,
  Zap,
  Link2,
  TrendingUp,
  HelpCircle,
} from "lucide-react";
import type { RiskItem, Severity } from "@/types/intelligence";
import { SEVERITY_STYLES } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RiskCardProps {
  readonly risks: readonly RiskItem[];
  readonly criticalCount: number;
  readonly isLoading?: boolean;
  readonly errorMessage?: string | null;
}

// ---------------------------------------------------------------------------
// Severity config
// ---------------------------------------------------------------------------

interface SeverityConfig {
  readonly label: string;
  readonly icon: React.ElementType;
  readonly bannerClass: string;
}

const SEVERITY_CONFIG: Record<Severity, SeverityConfig> = {
  critical: {
    label: "Critical",
    icon: OctagonAlert,
    bannerClass: "border-red-200 bg-red-50/60",
  },
  high: {
    label: "High",
    icon: ShieldAlert,
    bannerClass: "border-orange-200 bg-orange-50/60",
  },
  medium: {
    label: "Medium",
    icon: AlertTriangle,
    bannerClass: "border-amber-200 bg-amber-50/40",
  },
  low: {
    label: "Low",
    icon: Zap,
    bannerClass: "border-emerald-200 bg-emerald-50/40",
  },
};

// ---------------------------------------------------------------------------
// Risk type config
// ---------------------------------------------------------------------------

const RISK_TYPE_ICONS: Record<string, React.ElementType> = {
  risk: AlertTriangle,
  blocker: OctagonAlert,
  dependency: Link2,
  escalation: TrendingUp,
  unresolved_issue: HelpCircle,
};

function getRiskTypeIcon(riskType: string): React.ElementType {
  return RISK_TYPE_ICONS[riskType] ?? AlertTriangle;
}

function formatRiskType(riskType: string): string {
  return riskType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Single risk item
// ---------------------------------------------------------------------------

interface SingleRiskProps {
  readonly risk: RiskItem;
  readonly index: number;
}

function SingleRisk({ risk, index }: SingleRiskProps) {
  const severityConfig = SEVERITY_CONFIG[risk.severity];
  const severityStyle = SEVERITY_STYLES[risk.severity];
  const SeverityIcon = severityConfig.icon;

  return (
    <article
      className={cn(
        "group rounded-xl border p-5 transition-all duration-200 ease-out",
        "hover:-translate-y-0.5 hover:shadow-md",
        severityConfig.bannerClass
      )}
      aria-label={`Risk ${index + 1}: ${risk.description.slice(0, 60)}`}
    >
      {/* Header: severity badge + risk type */}
      <div className="flex items-start justify-between gap-3 mb-3">
        {/* Severity badge */}
        <Badge
          variant="outline"
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
            severityStyle
          )}
        >
          <SeverityIcon className="h-3 w-3" aria-hidden="true" />
          {severityConfig.label}
        </Badge>

        {/* Risk type */}
        <div className="flex items-center gap-1.5 text-xs text-slate-400 shrink-0">
          {React.createElement(getRiskTypeIcon(risk.risk_type), {
            className: "h-3 w-3",
            "aria-hidden": true,
          })}
          <span>{formatRiskType(risk.risk_type)}</span>
        </div>
      </div>

      {/* Description */}
      <p className="text-sm leading-relaxed text-slate-800 font-medium">
        {risk.description}
      </p>

      {/* Mitigation */}
      {risk.mitigation && (
        <div className="mt-3 flex gap-2 rounded-lg bg-white/60 border border-white/80 px-3 py-2.5">
          <Lightbulb
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-medium text-slate-500 mb-0.5 uppercase tracking-wide">
              Mitigation
            </p>
            <p className="text-xs leading-relaxed text-slate-600">
              {risk.mitigation}
            </p>
          </div>
        </div>
      )}

      {/* Owner attribution */}
      {risk.owner && (
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-400">
          <User className="h-3 w-3" aria-hidden="true" />
          <span>Owner: {risk.owner}</span>
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Critical count banner
// ---------------------------------------------------------------------------

interface CriticalBannerProps {
  readonly count: number;
}

function CriticalBanner({ count }: CriticalBannerProps) {
  if (count === 0) return null;

  return (
    <div
      className="mb-4 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5"
      role="alert"
      aria-label={`${count} critical risk${count === 1 ? "" : "s"} detected`}
    >
      <OctagonAlert className="h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
      <p className="text-sm font-medium text-red-700">
        {count} critical {count === 1 ? "risk" : "risks"} detected — immediate attention required
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function RiskCardSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-5 w-32" />
        </div>
      </CardHeader>
      <CardContent className="px-6 pb-6">
        <Skeleton className="mb-4 h-10 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-100 bg-slate-50 p-5 space-y-3"
            >
              <div className="flex items-start justify-between">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <div className="rounded-lg border border-slate-100 bg-white p-2.5 space-y-1.5">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Error / Empty states
// ---------------------------------------------------------------------------

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="rounded-xl border border-red-100 bg-red-50/40 shadow-sm">
      <CardContent className="px-6 py-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
          <p className="text-sm font-medium text-red-700">
            Failed to load risk analysis
          </p>
          <p className="text-xs text-red-500 max-w-sm">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardContent className="px-6 py-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50">
            <FileX className="h-5 w-5 text-emerald-500" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-slate-600">
            No risks identified
          </p>
          <p className="text-xs text-slate-400 max-w-sm">
            No risks or blockers were detected in this meeting. The AI found no
            significant concerns to flag.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Sort order — critical first, then high, medium, low
// ---------------------------------------------------------------------------

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function sortRisksBySeverity(risks: readonly RiskItem[]): RiskItem[] {
  return [...risks].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * RiskCard
 *
 * Renders AI-detected risks sorted by severity (critical first).
 * Displays a critical count banner when critical risks are present.
 * Responsive 2-column grid on tablet+.
 */
export default function RiskCard({
  risks,
  criticalCount,
  isLoading = false,
  errorMessage = null,
}: RiskCardProps) {
  if (isLoading) return <RiskCardSkeleton />;
  if (errorMessage) return <ErrorState message={errorMessage} />;
  if (risks.length === 0) return <EmptyState />;

  const sorted = sortRisksBySeverity(risks);

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3 pt-5 px-6">
        <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50"
            aria-hidden="true"
          >
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <div>
            Risk Analysis
            <span className="ml-2 text-sm font-normal text-slate-400">
              ({risks.length})
            </span>
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent className="px-6 pb-6">
        <CriticalBanner count={criticalCount} />

        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          role="list"
          aria-label="Risk analysis results"
        >
          {sorted.map((risk, i) => (
            <div key={i} role="listitem">
              <SingleRisk risk={risk} index={i} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
