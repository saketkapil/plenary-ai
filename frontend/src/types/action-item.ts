/**
 * types/action-item.ts
 *
 * Canonical TypeScript interfaces for the Action Center module.
 * Mirrors the backend API response exactly — snake_case throughout.
 * All fields are readonly.
 *
 * API source:
 *   GET /meetings/{id}/action-items  → ActionItemsListResponse
 */

// ---------------------------------------------------------------------------
// Enums — mirror backend ActionItemStatus exactly
// ---------------------------------------------------------------------------

export type ActionItemStatus = "open" | "in_progress" | "done";

/**
 * UI-extended status — maps backend values to display labels.
 * "cancelled" is a UI-only filter option (no backend equivalent yet).
 */
export type ActionItemStatusUI =
  | "open"
  | "in_progress"
  | "done"
  | "cancelled";

/**
 * Priority is not stored in the DB action_items table.
 * It is a UI-derived field used for filtering and display.
 * When populated from the intelligence endpoint it can carry a real value.
 * Otherwise it defaults to "medium".
 */
export type ActionItemPriority = "critical" | "high" | "medium" | "low";

// ---------------------------------------------------------------------------
// API response types
// ---------------------------------------------------------------------------

/**
 * A single action item from GET /meetings/{id}/action-items
 */
export interface ActionItem {
  readonly id: number;
  readonly meeting_id: number;
  readonly task: string;
  readonly assignee: string | null;
  readonly deadline: string | null;  // ISO datetime string or null
  readonly status: ActionItemStatus;
  readonly created_at: string;       // ISO datetime string
}

/**
 * Full response from GET /meetings/{id}/action-items
 */
export interface ActionItemsListResponse {
  readonly meeting_id: number;
  readonly action_items: readonly ActionItem[];
  readonly total: number;
}

// ---------------------------------------------------------------------------
// Enriched / derived UI types
// ---------------------------------------------------------------------------

/**
 * Action item enriched with computed UI fields.
 * Created once in the hook, passed to all components.
 */
export interface EnrichedActionItem extends ActionItem {
  /** Zero-based index for stable key in lists. */
  readonly index: number;
  /** Derived priority — defaults to "medium" when not available. */
  readonly priority: ActionItemPriority;
  /** Normalised assignee label — never null; falls back to "Unassigned". */
  readonly assignee_label: string;
  /** Whether the deadline has passed and status is not "done". */
  readonly is_overdue: boolean;
  /** Days until deadline (negative = overdue). Null if no deadline. */
  readonly days_until_due: number | null;
  /** Derived category label (extracted from task text heuristic). */
  readonly category: string;
}

// ---------------------------------------------------------------------------
// Filter & sort state
// ---------------------------------------------------------------------------

export type ActionSortKey =
  | "newest"
  | "oldest"
  | "priority"
  | "due_date"
  | "status"
  | "alphabetical";

export interface ActionFilterState {
  readonly status: ActionItemStatus | "all";
  readonly priority: ActionItemPriority | "all";
  readonly assignee: string | "all";
  readonly category: string | "all";
  readonly sort: ActionSortKey;
  readonly showOverdueOnly: boolean;
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export interface ActionItemStats {
  readonly total: number;
  readonly open: number;
  readonly in_progress: number;
  readonly done: number;
  readonly overdue: number;
  readonly high_priority: number;     // critical + high
  readonly completion_rate: number;   // 0–100
}

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

export interface UseActionItemsReturn {
  /** All enriched items (unfiltered). */
  readonly items: readonly EnrichedActionItem[];
  /** Items after search + filter + sort. */
  readonly filteredItems: readonly EnrichedActionItem[];
  /** Computed statistics over all items. */
  readonly stats: ActionItemStats | undefined;
  /** Meeting ID being displayed. */
  readonly meetingId: number;
  /** Current search query. */
  readonly searchQuery: string;
  /** Update search query. */
  readonly setSearchQuery: (q: string) => void;
  /** Current filter state. */
  readonly filters: ActionFilterState;
  /** Update filter state (partial patch). */
  readonly setFilters: (patch: Partial<ActionFilterState>) => void;
  /** All unique assignee labels (for filter dropdown). */
  readonly assigneeOptions: readonly string[];
  /** All unique category labels (for filter dropdown). */
  readonly categoryOptions: readonly string[];
  /** True while initial fetch is in flight. */
  readonly isLoading: boolean;
  /** True when fetch has failed. */
  readonly isError: boolean;
  /** Human-readable error message or null. */
  readonly errorMessage: string | null;
  /** True while any fetch is in flight (initial or background). */
  readonly isFetching: boolean;
  /** Trigger a manual refetch. */
  readonly refetch: () => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const PRIORITY_ORDER: Readonly<Record<ActionItemPriority, number>> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
} as const;

export const STATUS_LABELS: Readonly<Record<ActionItemStatus, string>> = {
  open: "Pending",
  in_progress: "In Progress",
  done: "Completed",
} as const;

export const PRIORITY_LABELS: Readonly<Record<ActionItemPriority, string>> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
} as const;

// ---------------------------------------------------------------------------
// Pure utility functions
// ---------------------------------------------------------------------------

/**
 * Parse an ISO datetime string into a JS Date, returning null on failure.
 */
export function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Calculate days between now and a deadline.
 * Negative = overdue. Null if no deadline.
 */
export function daysUntilDue(deadline: string | null): number | null {
  const d = parseDate(deadline);
  if (!d) return null;
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/**
 * Determine if an action item is overdue.
 */
export function isOverdue(item: ActionItem): boolean {
  if (item.status === "done") return false;
  const days = daysUntilDue(item.deadline);
  return days !== null && days < 0;
}

/**
 * Format an ISO date string for display.
 * Returns empty string if null.
 */
export function formatDeadline(iso: string | null): string {
  const d = parseDate(iso);
  if (!d) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

/**
 * Format a relative due date ("Today", "Tomorrow", "3 days", "2 weeks ago").
 */
export function formatRelativeDue(iso: string | null): string {
  const days = daysUntilDue(iso);
  if (days === null) return "";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "1 day overdue";
  if (days > 0 && days <= 7) return `Due in ${days} days`;
  if (days > 7 && days <= 30) return `Due in ${Math.ceil(days / 7)} weeks`;
  if (days > 30) return `Due in ${Math.ceil(days / 30)} months`;
  if (days < -1) return `${Math.abs(days)} days overdue`;
  return "";
}

/**
 * Format ISO datetime as a relative time string ("2 hours ago", "just now").
 */
export function formatRelativeTime(iso: string): string {
  const d = parseDate(iso);
  if (!d) return "";
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDeadline(iso);
}

/**
 * Heuristically derive a category from a task string.
 * Used as fallback when the API doesn't provide a category field.
 */
export function deriveCategory(task: string): string {
  const lower = task.toLowerCase();
  if (/follow.?up|schedule|meeting|call|sync/i.test(lower)) return "Follow-up";
  if (/review|approve|check|verify|confirm/i.test(lower)) return "Review";
  if (/send|share|notify|email|message|inform/i.test(lower)) return "Communication";
  if (/fix|bug|issue|error|problem|resolve/i.test(lower)) return "Bug Fix";
  if (/build|implement|develop|create|write|add/i.test(lower)) return "Development";
  if (/deploy|release|ship|launch|publish/i.test(lower)) return "Deployment";
  if (/document|update|spec|plan|draft/i.test(lower)) return "Documentation";
  if (/research|investigate|analyse|analyze|explore/i.test(lower)) return "Research";
  if (/test|qa|quality|validate/i.test(lower)) return "Testing";
  return "General";
}

/**
 * Enrich a raw action item with computed display fields.
 */
export function enrichActionItem(
  item: ActionItem,
  index: number
): EnrichedActionItem {
  return {
    ...item,
    index,
    priority: "medium",                                 // DB has no priority — default
    assignee_label: item.assignee?.trim() || "Unassigned",
    is_overdue: isOverdue(item),
    days_until_due: daysUntilDue(item.deadline),
    category: deriveCategory(item.task),
  };
}

/**
 * Compute aggregate statistics from enriched items.
 */
export function computeStats(
  items: readonly EnrichedActionItem[]
): ActionItemStats {
  let open = 0;
  let in_progress = 0;
  let done = 0;
  let overdue = 0;
  let high_priority = 0;

  for (const item of items) {
    if (item.status === "open") open++;
    else if (item.status === "in_progress") in_progress++;
    else if (item.status === "done") done++;
    if (item.is_overdue) overdue++;
    if (item.priority === "critical" || item.priority === "high") high_priority++;
  }

  return {
    total: items.length,
    open,
    in_progress,
    done,
    overdue,
    high_priority,
    completion_rate:
      items.length > 0 ? Math.round((done / items.length) * 100) : 0,
  };
}

/**
 * Apply search query to items — matches task, assignee_label.
 */
export function applySearch(
  items: readonly EnrichedActionItem[],
  query: string
): readonly EnrichedActionItem[] {
  if (!query.trim()) return items;
  const lower = query.toLowerCase().trim();
  return items.filter(
    (item) =>
      item.task.toLowerCase().includes(lower) ||
      item.assignee_label.toLowerCase().includes(lower) ||
      item.category.toLowerCase().includes(lower)
  );
}

/**
 * Apply filters to items.
 */
export function applyFilters(
  items: readonly EnrichedActionItem[],
  filters: ActionFilterState
): readonly EnrichedActionItem[] {
  let result = items.slice() as EnrichedActionItem[];

  if (filters.status !== "all") {
    result = result.filter((i) => i.status === filters.status);
  }
  if (filters.priority !== "all") {
    result = result.filter((i) => i.priority === filters.priority);
  }
  if (filters.assignee !== "all") {
    result = result.filter((i) => i.assignee_label === filters.assignee);
  }
  if (filters.category !== "all") {
    result = result.filter((i) => i.category === filters.category);
  }
  if (filters.showOverdueOnly) {
    result = result.filter((i) => i.is_overdue);
  }

  return result;
}

/**
 * Sort items by the given key.
 */
export function applySort(
  items: readonly EnrichedActionItem[],
  sort: ActionSortKey
): readonly EnrichedActionItem[] {
  const arr = items.slice() as EnrichedActionItem[];
  switch (sort) {
    case "newest":
      return arr.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    case "oldest":
      return arr.sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    case "priority":
      return arr.sort(
        (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
      );
    case "due_date":
      return arr.sort((a, b) => {
        if (!a.deadline && !b.deadline) return 0;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      });
    case "status": {
      const statusOrder: Record<ActionItemStatus, number> = {
        in_progress: 0,
        open: 1,
        done: 2,
      };
      return arr.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
    }
    case "alphabetical":
      return arr.sort((a, b) => a.task.localeCompare(b.task));
    default:
      return arr;
  }
}
