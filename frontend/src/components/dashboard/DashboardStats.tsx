"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Video, Activity, CheckCircle2, AlertCircle } from "lucide-react";
import { Meeting } from "@/types";
import { StatCard } from "@/components/ui/stat-card";
import { BlurFade } from "@/components/ui/blur-fade";

interface DashboardStatsProps {
  meetings: Meeting[];
  isLoading: boolean;
}

export default function DashboardStats({ meetings, isLoading }: DashboardStatsProps) {
  const router = useRouter();

  const totalCount = meetings.length;
  const processingCount = meetings.filter((m) =>
    ["processing", "queued", "transcribing", "diarizing", "embedding", "uploaded", "ocr_processing", "chunking"].includes(
      m.status?.toLowerCase()
    ) && m.status?.toLowerCase() !== "created" && Boolean(m.file_key || m.status?.toLowerCase() !== "uploaded")
  ).length;

  const completedCount = meetings.filter((m) =>
    ["completed", "summary_ready", "embedding_complete", "ocr_complete"].includes(m.status?.toLowerCase())
  ).length;

  const failedCount = meetings.filter((m) => m.status?.toLowerCase() === "failed").length;

  // Calculate completion rate
  const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const cards = [
    {
      title: "Total Meetings",
      value: totalCount,
      icon: <Video className="h-5 w-5 text-amber-400" />,
      description: "All uploaded & recorded sessions",
      filterPath: "/meetings",
      variant: "glow" as const,
    },
    {
      title: "Processing",
      value: processingCount,
      icon: <Activity className="h-5 w-5 text-amber-400" />,
      description: processingCount === 1 ? "1 meeting active in AI pipeline" : `${processingCount} meetings in pipeline`,
      filterPath: "/meetings?status=processing",
      variant: "default" as const,
    },
    {
      title: "Completed",
      value: completedCount,
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-400" />,
      change: completionRate,
      changeLabel: "completion rate",
      trend: "up" as const,
      description: `${completionRate}% analysis success rate`,
      filterPath: "/meetings?status=completed",
      variant: "default" as const,
    },
    {
      title: "Needs Attention",
      value: failedCount,
      icon: <AlertCircle className="h-5 w-5 text-rose-400" />,
      description: failedCount === 0 ? "All pipeline runs healthy" : `${failedCount} requires retry`,
      filterPath: "/meetings?status=failed",
      variant: failedCount > 0 ? ("glow" as const) : ("default" as const),
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {cards.map((card, index) => (
        <BlurFade key={card.title} delay={0.05 * index} inView={false}>
          <div
            onClick={() => router.push(card.filterPath)}
            className="cursor-pointer transition-transform hover:scale-[1.01]"
          >
            <StatCard
              title={card.title}
              value={isLoading ? 0 : card.value}
              animated={!isLoading}
              icon={card.icon}
              description={card.description}
              change={card.change}
              changeLabel={card.changeLabel}
              trend={card.trend}
              variant={card.variant}
            />
          </div>
        </BlurFade>
      ))}
    </div>
  );
}
