/**
 * components/recommendations/FollowUpCard.tsx
 *
 * Renders the follow-up section: action items + follow-up recommendations
 * derived from the intelligence result.
 * Pure presentation — no hooks.
 */

"use client";

import React, { memo } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CalendarClock,
  User,
  Tag,
  CheckSquare,
  RotateCcw,
  Calendar,
  MailOpen,
} from "lucide-react";
import { PRIORITY_STYLES } from "@/types/intelligence";
import type { FollowUpItem, Priority } from "@/types/recommendations";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FollowUpCardProps {
  readonly items: readonly FollowUpItem[];
  readonly isLoading?: boolean;
}

// ---------------------------------------------------------------------------
// Category config
// ---------------------------------------------------------------------------

const CATEGORY_CONFIG = {
  action:    { icon: CheckSquare, label: "Action",    dot: "bg-emerald-400" },
  email:     { icon: MailOpen,    label: "Email",     dot: "bg-sky-400" },
  agenda:    { icon: Calendar,    label: "Agenda",    dot: "bg-violet-400" },
  follow_up: { icon: RotateCcw,   label: "Follow-up", dot: "bg-amber-400" },
} as const;

// ---------------------------------------------------------------------------
// Relative date
// ---------------------------------------------------------------------------

function formatRelative(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const days = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days <= 7) return `In ${days} days`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ---------------------------------------------------------------------------
// Single item row
// ---------------------------------------------------------------------------

interface ItemRowProps {
  readonly item: FollowUpItem;
}

function ItemRow({ item }: ItemRowProps) {
  const cat = CATEGORY_CONFIG[item.category];
  const Icon = cat.icon;
  const priorityStyle = PRIORITY_STYLES[item.priority as Priority] ?? PRIORITY_STYLES.medium;
  const relDate = formatRelative(item.deadline);

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5",
        "shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300"
      )}
    >
      {/* Category dot + icon */}
      <div
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
          item.category === "action"    ? "bg-emerald-50" :
          item.category === "email"     ? "bg-sky-50" :
          item.category === "agenda"    ? "bg-violet-50" : "bg-amber-50"
        )}
        aria-hidden="true"
      >
        <Icon className={cn(
          "h-3.5 w-3.5",
          item.category === "action"    ? "text-emerald-600" :
          item.category === "email"     ? "text-sky-600" :
          item.category === "agenda"    ? "text-violet-600" : "text-amber-600"
        )} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 space-y-1">
        <p className="text-sm font-medium text-slate-800 leading-snug">{item.title}</p>
        {item.description && (
          <p className="text-xs text-slate-500 leading-snug line-clamp-2">
            {item.description}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Badge
            variant="outline"
            className={cn("rounded-full border text-[10px] px-2 py-0", priorityStyle)}
          >
            {item.priority}
          </Badge>
          <Badge
            variant="outline"
            className="rounded-full border-slate-200 bg-slate-50 text-[10px] text-slate-500 px-2 py-0"
          >
            <Tag className="mr-1 h-2.5 w-2.5" aria-hidden="true" />
            {cat.label}
          </Badge>
          {item.owner && (
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              <User className="h-2.5 w-2.5" aria-hidden="true" />
              {item.owner}
            </span>
          )}
          {relDate && (
            <span className={cn(
              "flex items-center gap-1 text-[10px]",
              relDate.includes("overdue") ? "text-red-500" : "text-slate-400"
            )}>
              <CalendarClock className="h-2.5 w-2.5" aria-hidden="true" />
              {relDate}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function FollowUpSkeleton() {
  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <Skeleton className="h-5 w-36" />
      </CardHeader>
      <CardContent className="px-5 pb-5 space-y-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-100 px-4 py-3.5">
            <Skeleton className="h-7 w-7 rounded-lg shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <div className="flex gap-2 pt-0.5">
                <Skeleton className="h-4 w-12 rounded-full" />
                <Skeleton className="h-4 w-16 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function FollowUpCardInner({ items, isLoading = false }: FollowUpCardProps) {
  if (isLoading) return <FollowUpSkeleton />;
  if (items.length === 0) return null;

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-2 pt-5 px-5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <CalendarClock className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          Follow-Up Items
          <span className="text-xs font-normal text-slate-400 ml-1">
            ({items.length})
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5">
        <div className="space-y-2.5" role="list" aria-label="Follow-up items">
          {items.map((item) => (
            <div key={item.id} role="listitem">
              <ItemRow item={item} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const FollowUpCard = memo(FollowUpCardInner);
FollowUpCard.displayName = "FollowUpCard";
export default FollowUpCard;
