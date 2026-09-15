"use client";

import React from "react";
import { Upload, Plus, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

interface EmptyMeetingsProps {
  onUploadClick: () => void;
}

export default function EmptyMeetings({ onUploadClick }: EmptyMeetingsProps) {
  return (
    <div className="py-8">
      <EmptyState
        variant="ai"
        icon={<Sparkles className="h-9 w-9 text-purple-400" />}
        title="Welcome to Plenary AI"
        description="Get started by uploading your first meeting audio, video, or PDF document. Our AI pipeline will transcribe, diarize, and generate executive summaries automatically."
        action={{
          label: "Upload Meeting Recording",
          onClick: onUploadClick,
          icon: <Upload className="h-4 w-4" />,
          variant: "default",
        }}
        secondaryAction={{
          label: "Create Meeting Shell",
          onClick: onUploadClick,
          icon: <Plus className="h-4 w-4" />,
          variant: "outline",
        }}
      />
    </div>
  );
}
