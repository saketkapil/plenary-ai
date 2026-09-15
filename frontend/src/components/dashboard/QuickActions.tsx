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
            background="linear-gradient(135deg, #9b2c2c 0%, #b91c1c 50%, #b45309 100%)"
            className="h-10 px-5 shadow-lg shadow-red-950/40 border border-amber-500/35 hover:shadow-amber-500/20 font-semibold text-sm w-full sm:w-auto"
          >
            <div className="flex items-center gap-2 text-white">
              <Upload className="h-4 w-4 text-amber-200" />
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
            variant="glass"
            onClick={onOpenCreate}
            className="h-10 px-4 gap-2 border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-amber-500/10 hover:border-amber-500/40 text-[var(--text-primary)] hover:text-[#9b2c2c] dark:hover:text-amber-200 shadow-sm"
          >
            <Plus className="h-4 w-4 text-amber-500 dark:text-amber-400" />
            <span>Schedule Blank Meeting</span>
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
            className="h-10 gap-2 text-[var(--text-secondary)] hover:text-stone-900 dark:hover:text-amber-200 hover:bg-amber-500/10"
          >
            <Video className="h-4 w-4 text-amber-600 dark:text-amber-400/80" />
            <span>All Meetings</span>
          </Button>
        </motion.div>
      </div>
    </BlurFade>
  );
}
