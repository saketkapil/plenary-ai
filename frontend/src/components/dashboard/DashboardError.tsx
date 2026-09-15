"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

interface DashboardErrorProps {
  onRetry: () => void;
  message?: string;
}

export default function DashboardError({ onRetry, message }: DashboardErrorProps) {
  return (
    <div className="py-12 max-w-lg mx-auto">
      <EmptyState
        variant="error"
        icon={<AlertTriangle className="h-8 w-8 text-rose-400" />}
        title="Unable to load your meetings"
        description={message || "An unexpected error occurred while communicating with the server. Please check your connection and try again."}
        action={{
          label: "Retry Connection",
          onClick: onRetry,
          icon: <RefreshCw className="h-4 w-4" />,
          variant: "destructive",
        }}
      />
    </div>
  );
}
