/**
 * components/intelligence/MeetingMetadata.tsx
 *
 * Displays structured meeting metadata as a responsive key-value grid.
 * Presentation-only: receives all data via typed props, knows nothing
 * about hooks or services.
 *
 * Fields displayed:
 *   Meeting ID · Language · Duration · Owner ID · Upload Date ·
 *   Processing Completed · Status · Model Used
 */

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Hash,
  Globe,
  Clock,
  User,
  CalendarDays,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Cpu,
  Info,
} from "lucide-react";
import type { MeetingStatus } from "@/types/intelligence";
import { formatDuration } from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MeetingMetadataProps {
  readonly meetingId: number;
  readonly title: string;
  readonly ownerId: number;
  readonly language: string | null;
  readonly duration: number | null;
  readonly status: MeetingStatus;
  readonly uploadedAt: string;
  readonly processingCompletedAt: string | null;
  readonly modelUsed?: string;
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Status badge config
// ---------------------------------------------------------------------------

interface StatusConfig {
  readonly label: string;
  readonly className: string;
  readonly icon: React.ReactNode;
}

const STATUS_CONFIGS: Partial<Record<MeetingStatus, StatusConfig>> = {
  embedding_complete: {
    label: "Complete",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  summary_ready: {
    label: "Complete",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  completed: {
    label: "Processed",
    className: "bg-blue-50 text-blue-700 border-blue-200",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  processing: {
    label: "Processing",
    className: "bg-amber-50 text-amber-700 border-amber-200",
    icon: <Loader2 className="h-3 w-3 animate-spin" />,
  },
  failed: {
    label: "Failed",
    className: "bg-red-50 text-red-700 border-red-200",
    icon: <AlertCircle className="h-3 w-3" />,
  },
};

function getStatusConfig(status: MeetingStatus): StatusConfig {
  return (
    STATUS_CONFIGS[status] ?? {
      label: status.replace(/_/g, " "),
      className: "bg-slate-50 text-slate-600 border-slate-200",
      icon: <Info className="h-3 w-3" />,
    }
  );
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function formatDate(isoString: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

function formatLanguage(code: string | null): string {
  if (!code) return "Unknown";
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    return name ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

// ---------------------------------------------------------------------------
// MetadataField — single key-value cell
// ---------------------------------------------------------------------------

interface MetadataFieldProps {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly value: React.ReactNode;
}

function MetadataField({ icon, label, value }: MetadataFieldProps) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-slate-100 bg-slate-50/60 px-4 py-3 transition-colors hover:bg-slate-50">
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400 uppercase tracking-wide">
        <span className="text-slate-400">{icon}</span>
        {label}
      </div>
      <div className="text-sm font-medium text-slate-800 leading-snug">
        {value}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function MeetingMetadataSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <Skeleton className="h-5 w-36" />
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col gap-1.5 rounded-lg border border-slate-100 bg-slate-50/60 px-4 py-3"
            >
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-24" />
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

/**
 * MeetingMetadata
 *
 * Renders a responsive grid of meeting metadata fields.
 * Provides skeleton loading state and graceful fallbacks for missing values.
 */
export default function MeetingMetadata({
  meetingId,
  ownerId,
  language,
  duration,
  status,
  uploadedAt,
  processingCompletedAt,
  modelUsed,
  isLoading = false,
}: MeetingMetadataProps) {
  if (isLoading) {
    return <MeetingMetadataSkeleton />;
  }

  const statusConfig = getStatusConfig(status);

  return (
    <Card className="rounded-xl border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <Info className="h-4 w-4 text-slate-400" />
          Meeting Details
        </CardTitle>
      </CardHeader>

      <CardContent>
        <div
          className={cn(
            "grid gap-3",
            "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
          )}
        >
          {/* Meeting ID */}
          <MetadataField
            icon={<Hash className="h-3 w-3" />}
            label="Meeting ID"
            value={
              <span className="font-mono text-slate-600">#{meetingId}</span>
            }
          />

          {/* Language */}
          <MetadataField
            icon={<Globe className="h-3 w-3" />}
            label="Language"
            value={formatLanguage(language)}
          />

          {/* Duration */}
          <MetadataField
            icon={<Clock className="h-3 w-3" />}
            label="Duration"
            value={
              duration != null ? formatDuration(duration) : "—"
            }
          />

          {/* Owner */}
          <MetadataField
            icon={<User className="h-3 w-3" />}
            label="Owner"
            value={
              <span className="text-slate-600 font-mono text-xs">
                User #{ownerId}
              </span>
            }
          />

          {/* Upload Date */}
          <MetadataField
            icon={<CalendarDays className="h-3 w-3" />}
            label="Uploaded"
            value={
              <span className="text-slate-600">{formatDate(uploadedAt)}</span>
            }
          />

          {/* Processing Completed */}
          <MetadataField
            icon={<CheckCircle2 className="h-3 w-3" />}
            label="Processed"
            value={
              processingCompletedAt ? (
                <span className="text-slate-600">
                  {formatDate(processingCompletedAt)}
                </span>
              ) : (
                <span className="text-slate-400 italic">Not yet</span>
              )
            }
          />

          {/* Status */}
          <MetadataField
            icon={<Info className="h-3 w-3" />}
            label="Status"
            value={
              <Badge
                variant="outline"
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border",
                  statusConfig.className
                )}
              >
                {statusConfig.icon}
                {statusConfig.label}
              </Badge>
            }
          />

          {/* Model Used */}
          <MetadataField
            icon={<Cpu className="h-3 w-3" />}
            label="AI Model"
            value={
              modelUsed ? (
                <span className="truncate text-slate-600">{modelUsed}</span>
              ) : (
                <span className="text-slate-400 italic">Not available</span>
              )
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
