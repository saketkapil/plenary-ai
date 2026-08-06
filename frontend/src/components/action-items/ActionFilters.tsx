/**
 * components/action-items/ActionFilters.tsx
 *
 * Filter + sort bar for the Action Center.
 *
 * Controls:
 *   - Status filter
 *   - Priority filter
 *   - Assignee filter
 *   - Category filter
 *   - Sort order
 *   - Overdue toggle
 *   - Active filter count badge
 *   - Reset all button
 *
 * Pure presentation — caller owns state via hook.
 */

import React from "react";
import { SlidersHorizontal, X, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type {
  ActionFilterState,
  ActionItemPriority,
  ActionItemStatus,
  ActionSortKey,
} from "@/types/action-item";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionFiltersProps {
  readonly filters: ActionFilterState;
  readonly onFiltersChange: (patch: Partial<ActionFilterState>) => void;
  readonly assigneeOptions: readonly string[];
  readonly categoryOptions: readonly string[];
  readonly totalVisible: number;
  readonly totalAll: number;
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function countActive(filters: ActionFilterState): number {
  let n = 0;
  if (filters.status !== "all") n++;
  if (filters.priority !== "all") n++;
  if (filters.assignee !== "all") n++;
  if (filters.category !== "all") n++;
  if (filters.showOverdueOnly) n++;
  if (filters.sort !== "newest") n++;
  return n;
}

// ---------------------------------------------------------------------------
// Shared select
// ---------------------------------------------------------------------------

interface FilterSelectProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly options: readonly { value: string; label: string }[];
  readonly active?: boolean;
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  active,
}: FilterSelectProps) {
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-8 rounded-lg border bg-white pl-2.5 pr-7 text-xs font-medium",
          "text-slate-700 shadow-sm appearance-none cursor-pointer",
          "focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100",
          "transition-colors duration-150",
          active
            ? "border-indigo-300 bg-indigo-50 text-indigo-700"
            : "border-slate-200"
        )}
        aria-label={label}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {/* Custom chevron */}
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path
            d="M2 3.5L5 6.5L8 3.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ActionFilters({
  filters,
  onFiltersChange,
  assigneeOptions,
  categoryOptions,
  totalVisible,
  totalAll,
  className,
}: ActionFiltersProps) {
  const activeCount = countActive(filters);

  const handleReset = () => {
    onFiltersChange({
      status: "all",
      priority: "all",
      assignee: "all",
      category: "all",
      sort: "newest",
      showOverdueOnly: false,
    });
  };

  // Build options arrays
  const statusOptions: { value: string; label: string }[] = [
    { value: "all", label: "All Status" },
    { value: "open", label: "Pending" },
    { value: "in_progress", label: "In Progress" },
    { value: "done", label: "Completed" },
  ];

  const priorityOptions: { value: string; label: string }[] = [
    { value: "all", label: "All Priority" },
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ];

  const sortOptions: { value: string; label: string }[] = [
    { value: "newest", label: "Newest First" },
    { value: "oldest", label: "Oldest First" },
    { value: "priority", label: "By Priority" },
    { value: "due_date", label: "By Due Date" },
    { value: "status", label: "By Status" },
    { value: "alphabetical", label: "A → Z" },
  ];

  const assigneeOpts: { value: string; label: string }[] = [
    { value: "all", label: "All Assignees" },
    ...assigneeOptions.map((a) => ({ value: a, label: a })),
  ];

  const categoryOpts: { value: string; label: string }[] = [
    { value: "all", label: "All Categories" },
    ...categoryOptions.map((c) => ({ value: c, label: c })),
  ];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        className
      )}
      aria-label="Action item filters"
    >
      {/* Icon + badge */}
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Filters</span>
        {activeCount > 0 && (
          <Badge
            variant="outline"
            className="h-4 min-w-[16px] rounded-full border-indigo-200 bg-indigo-50 px-1.5 text-[10px] font-semibold text-indigo-700"
          >
            {activeCount}
          </Badge>
        )}
      </div>

      {/* Status */}
      <FilterSelect
        id="action-status-filter"
        label="Filter by status"
        value={filters.status}
        onChange={(v) => onFiltersChange({ status: v as ActionItemStatus | "all" })}
        options={statusOptions}
        active={filters.status !== "all"}
      />

      {/* Priority */}
      <FilterSelect
        id="action-priority-filter"
        label="Filter by priority"
        value={filters.priority}
        onChange={(v) => onFiltersChange({ priority: v as ActionItemPriority | "all" })}
        options={priorityOptions}
        active={filters.priority !== "all"}
      />

      {/* Assignee — only show if multiple assignees exist */}
      {assigneeOptions.length > 1 && (
        <FilterSelect
          id="action-assignee-filter"
          label="Filter by assignee"
          value={filters.assignee}
          onChange={(v) => onFiltersChange({ assignee: v })}
          options={assigneeOpts}
          active={filters.assignee !== "all"}
        />
      )}

      {/* Category */}
      {categoryOptions.length > 1 && (
        <FilterSelect
          id="action-category-filter"
          label="Filter by category"
          value={filters.category}
          onChange={(v) => onFiltersChange({ category: v })}
          options={categoryOpts}
          active={filters.category !== "all"}
        />
      )}

      {/* Sort */}
      <FilterSelect
        id="action-sort"
        label="Sort order"
        value={filters.sort}
        onChange={(v) => onFiltersChange({ sort: v as ActionSortKey })}
        options={sortOptions}
        active={filters.sort !== "newest"}
      />

      {/* Overdue toggle */}
      <button
        type="button"
        onClick={() =>
          onFiltersChange({ showOverdueOnly: !filters.showOverdueOnly })
        }
        aria-pressed={filters.showOverdueOnly}
        aria-label="Show overdue items only"
        title="Show overdue only"
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium",
          "transition-colors duration-150 shadow-sm",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
          filters.showOverdueOnly
            ? "border-red-300 bg-red-50 text-red-700"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-800"
        )}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Overdue</span>
      </button>

      {/* Spacer */}
      <span className="flex-1" />

      {/* Result count + reset */}
      <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
        <span aria-live="polite" aria-atomic="true">
          <strong className="font-semibold text-slate-700">{totalVisible}</strong>
          {" "}of {totalAll} tasks
        </span>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset all filters"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
