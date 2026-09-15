"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, Video, Search } from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { Button } from "@/components/ui/button";

import { motion } from "motion/react";

interface QuickActionsProps {
  onOpenUpload: () => void;
  onOpenCreate: () => void;
}

export default function QuickActions({ onOpenUpload, onOpenCreate }: QuickActionsProps) {
  const router = useRouter();

  return (
    <BlurFade delay={0.06} inView={false}>
      <div className="flex flex-wrap items-center gap-3 mb-8">
        {/* Upload Meeting Shimmer Button */}
        <motion.div
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.15 }}
          className="w-full sm:w-auto"
        >
          <ShimmerButton
            onClick={onOpenUpload}
            background="linear-gradient(135deg, var(--color-brand-primary) 0%, var(--color-brand-secondary) 100%)"
            className="h-10 px-5 shadow-lg shadow-purple-500/20 font-semibold text-sm w-full sm:w-auto"
          >
            <div className="flex items-center gap-2 text-white">
              <Upload className="h-4 w-4" />
              <span>Upload Meeting</span>
            </div>
          </ShimmerButton>
        </motion.div>

        {/* Create Meeting Button */}
        <motion.div
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.15 }}
        >
          <Button
            id="quick-action-create"
            variant="outline"
            onClick={onOpenCreate}
            className="gap-2 border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-purple-500/10 hover:border-purple-500/40 text-[var(--text-primary)] shadow-sm"
          >
            <Plus className="h-4 w-4 text-purple-400" />
            <span>New Meeting Shell</span>
          </Button>
        </motion.div>

        {/* View All Meetings */}
        <motion.div
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.15 }}
        >
          <Button
            id="quick-action-view-all"
            variant="ghost"
            onClick={() => router.push("/meetings")}
            className="gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-purple-500/10"
          >
            <Video className="h-4 w-4 text-purple-400" />
            <span>All Meetings</span>
          </Button>
        </motion.div>

        {/* Search Transcripts */}
        <motion.div
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.15 }}
          className="ml-auto hidden md:inline-flex"
        >
          <Button
            id="quick-action-search"
            variant="ghost"
            onClick={() => router.push("/search")}
            className="gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-purple-500/10"
          >
            <Search className="h-4 w-4 text-purple-400" />
            <span>Search Transcripts</span>
          </Button>
        </motion.div>
      </div>
    </BlurFade>
  );
}
