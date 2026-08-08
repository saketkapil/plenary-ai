/**
 * components/chat/ChatHeader.tsx
 *
 * Top bar for the chat page.
 * Displays: AI logo · meeting title · connected indicator ·
 *           message count · clear button · refresh button.
 *
 * Pure presentation — no hooks.
 */

import React from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Trash2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChatHeaderProps {
  readonly meetingTitle: string;
  readonly messageCount: number;
  readonly isLoading?: boolean;
  readonly isConnected?: boolean;
  readonly onClear: () => void;
  readonly onRefresh?: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ChatHeader({
  meetingTitle,
  messageCount,
  isLoading = false,
  isConnected = true,
  onClear,
  onRefresh,
}: ChatHeaderProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex items-center justify-between gap-3",
        "border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 py-3"
      )}
      aria-label="Chat header"
    >
      {/* Left: logo + meeting info */}
      <div className="flex items-center gap-3 min-w-0">
        {/* AI avatar */}
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-sm"
          aria-hidden="true"
        >
          <Sparkles className="h-4.5 w-4.5 text-white" />
        </div>

        <div className="min-w-0 flex flex-col gap-0.5">
          {/* Title */}
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900 leading-tight">
              Plenary AI
            </span>

            {/* Connected indicator */}
            <div
              className={cn(
                "flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                isConnected
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-500"
              )}
              aria-label={isConnected ? "Connected" : "Offline"}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  isConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                )}
                aria-hidden="true"
              />
              {isConnected ? "Online" : "Offline"}
            </div>
          </div>

          {/* Meeting title */}
          {isLoading ? (
            <Skeleton className="h-3.5 w-40" />
          ) : (
            <p className="text-xs text-slate-500 truncate max-w-[220px] sm:max-w-xs">
              {meetingTitle}
            </p>
          )}
        </div>
      </div>

      {/* Right: message count + actions */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Message count badge */}
        {messageCount > 0 && (
          <Badge
            variant="outline"
            className="hidden sm:inline-flex rounded-full border-slate-200 bg-slate-50 text-xs text-slate-500"
          >
            {messageCount} {messageCount === 1 ? "message" : "messages"}
          </Badge>
        )}

        {/* Refresh (re-fetch meeting title) */}
        {onRefresh && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefresh}
            aria-label="Refresh"
            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}

        {/* Clear conversation */}
        {messageCount > 0 && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClear}
            aria-label="Clear conversation"
            title="Clear conversation"
            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-500"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </header>
  );
}
