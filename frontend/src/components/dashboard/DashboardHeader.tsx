"use client";

import React from "react";
import { useAuth } from "@/contexts/AuthContext";
import { BlurFade } from "@/components/ui/blur-fade";
import { Sparkles } from "lucide-react";

export default function DashboardHeader() {
  const { user } = useAuth();

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = user?.full_name?.split(" ")[0] || "there";

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  return (
    <BlurFade delay={0.02} inView={false}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(124,58,237,0.08)] border border-[rgba(124,58,237,0.15)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-brand-primary)]">
              <Sparkles className="h-3 w-3 text-[var(--color-brand-primary)]" />
              Intelligence Hub
            </span>
            <span className="text-[11px] font-medium text-[var(--text-muted)] tracking-wide uppercase">• {todayFormatted}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            {greeting},{" "}
            <span className="text-gradient-brand">
              {firstName}
            </span>{" "}
            👋
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Transform meeting recordings into structured transcripts, summaries, and action items.
          </p>
        </div>
      </div>
    </BlurFade>
  );
}
