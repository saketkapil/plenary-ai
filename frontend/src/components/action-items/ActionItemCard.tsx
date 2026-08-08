/**
 * components/action-items/ActionItemCard.tsx
 *
 * Individual action item card — displays all fields with premium enterprise UI.
 *
 * Features:
 *   - Task title + description
 *   - Priority badge + Status badge
 *   - Assignee avatar + name
 *   - Due date with overdue indicator and countdown
 *   - Category chip
 *   - Created time (relative)
 *   - Hover actions (copy task text)
 *   - Overdue highlight ring
 *
 * Pure presentation — no hooks, no service calls.
 */

import React, { useState, useCallback } from "react";
import {
  User,
  Calendar,
  Clock,
  Copy,
  Check,
  Tag,
  AlertTriangle,
  Hash,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ActionPriorityBadge from "./ActionPriorityBadge";
import ActionStatusBadge from "./ActionStatusBadge";
import type { EnrichedActionItem } from "@/types/action-item";
import {
  formatRelativeDue,
  formatDeadline,
  formatRelativeTime,
} from "@/types/action-item";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionItemCardProps {
  readonly item: EnrichedActionItem;
}

// ---------------------------------------------------------------------------
// Assignee avatar
// ---------------------------------------------------------------------------

function AssigneeAvatar({ label }: { label: string }) {
  const isUnassigned = label === "Unassigned";
  const initials = isUnassigned
    ? "?"
    : label
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

  return (
    <div
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
        isUnassigned
          ? "bg-slate-100 text-slate-400 ring-1 ring-slate-200"
          : "bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200"
      )}
      aria-hidden="true"
      title={label}
    >
      {initials}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Due date display
// ---------------------------------------------------------------------------

function DueDateDisplay({ item }: { item: EnrichedActionItem }) {
  if (!item.deadline) return null;

  const relative = formatRelativeDue(item.deadline);
  const absolute = formatDeadline(item.deadline);

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-xs",
        item.is_overdue ? "text-red-600 font-medium" : "text-slate-500"
      )}
      title={absolute}
    >
      {item.is_overdue ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{relative || absolute}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Copy button
// ---------------------------------------------------------------------------

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — silently ignore
    }
  }, [text]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Copied" : "Copy task text"}
      title={copied ? "Copied!" : "Copy to clipboard"}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-md text-slate-400",
        "opacity-0 group-hover:opacity-100 transition-all duration-150",
        "hover:bg-slate-100 hover:text-slate-600",
        "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
        copied && "text-emerald-600 hover:text-emerald-600 opacity-100"
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function ActionItemCard({
  item,
}: ActionItemCardProps) {
  return (
    <article
      id={`action-item-${item.id}`}
      aria-label={`Action item: ${item.task}`}
      className={cn(
        "group relative flex flex-col gap-3 rounded-xl border bg-white px-4 py-4",
        "shadow-sm transition-all duration-200",
        "hover:shadow-md hover:border-slate-300 hover:-translate-y-px",
        item.is_overdue
          ? "border-red-200 bg-red-50/30"
          : item.status === "done"
          ? "border-slate-200 opacity-75"
          : "border-slate-200"
      )}
    >
      {/* Overdue indicator strip */}
      {item.is_overdue && (
        <div
          className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl bg-red-400"
          aria-hidden="true"
        />
      )}

      {/* Done strike-through overlay */}
      {item.status === "done" && (
        <div
          className="pointer-events-none absolute inset-0 rounded-xl"
          aria-hidden="true"
        />
      )}

      {/* Row 1: Badges + copy button */}
      <div className="flex flex-wrap items-center gap-2">
        <ActionPriorityBadge priority={item.priority} size="sm" />
        <ActionStatusBadge status={item.status} size="sm" />

        {/* Category chip */}
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500">
          <Tag className="h-2.5 w-2.5" aria-hidden="true" />
          {item.category}
        </span>

        {/* ID chip */}
        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-slate-300 ml-auto">
          <Hash className="h-2.5 w-2.5" aria-hidden="true" />
          {item.id}
        </span>

        {/* Copy button */}
        <CopyButton text={item.task} />
      </div>

      {/* Row 2: Task title */}
      <h3
        className={cn(
          "text-sm font-semibold text-slate-900 leading-snug",
          item.status === "done" && "line-through text-slate-400"
        )}
      >
        {item.task}
      </h3>

      {/* Row 3: Assignee + due date + created */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {/* Assignee */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          {item.assignee_label === "Unassigned" ? (
            <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          ) : (
            <AssigneeAvatar label={item.assignee_label} />
          )}
          <span
            className={
              item.assignee_label === "Unassigned"
                ? "italic text-slate-400"
                : "font-medium text-slate-700"
            }
          >
            {item.assignee_label}
          </span>
        </div>

        {/* Due date */}
        <DueDateDisplay item={item} />

        {/* Spacer */}
        <span className="flex-1" />

        {/* Created time */}
        <div className="flex items-center gap-1 text-[10px] text-slate-400">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span title={item.created_at}>
            {formatRelativeTime(item.created_at)}
          </span>
        </div>
      </div>
    </article>
  );
}
