"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { Sparkles, Inbox, FolderSearch, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type EmptyStateVariant = "default" | "search" | "ai" | "error" | "compact";

export interface EmptyStateAction {
  label: string;
  onClick?: () => void;
  href?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  icon?: React.ReactNode;
}

export interface EmptyStateProps extends Omit<HTMLMotionProps<"div">, "children"> {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  variant?: EmptyStateVariant;
  action?: EmptyStateAction | React.ReactNode;
  secondaryAction?: EmptyStateAction | React.ReactNode;
  children?: React.ReactNode;
}

const variantIcons: Record<EmptyStateVariant, React.ReactNode> = {
  default: <Inbox className="h-8 w-8 text-amber-500" />,
  search: <FolderSearch className="h-8 w-8 text-amber-600 dark:text-amber-400" />,
  ai: <Sparkles className="h-8 w-8 text-amber-500" />,
  error: <AlertCircle className="h-8 w-8 text-rose-400" />,
  compact: <Inbox className="h-6 w-6 text-amber-500" />,
};

export const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  (
    {
      title,
      description,
      icon,
      variant = "default",
      action,
      secondaryAction,
      children,
      className,
      ...props
    },
    ref
  ) => {
    const isCompact = variant === "compact";
    const renderedIcon = icon ?? variantIcons[variant];

    const renderAction = (act: EmptyStateAction | React.ReactNode) => {
      if (!act) return null;
      if (React.isValidElement(act)) return act;

      const actionObj = act as EmptyStateAction;
      return (
        <Button
          variant={actionObj.variant || "default"}
          onClick={actionObj.onClick}
          className="gap-2 font-medium"
        >
          {actionObj.icon}
          {actionObj.label}
        </Button>
      );
    };

    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          "relative flex flex-col items-center justify-center text-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] backdrop-blur-md overflow-hidden",
          isCompact ? "p-6" : "p-10 lg:p-14",
          className
        )}
        {...props}
      >
        {/* Ambient background glow */}
        <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 h-44 w-72 rounded-full bg-amber-600/10 blur-3xl" />

        <div className="relative z-10 flex flex-col items-center">
          {/* Icon with soft illuminated container */}
          <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/25 bg-amber-500/10 shadow-[0_0_24px_rgba(217,119,6,0.12)]">
            {renderedIcon}
          </div>
        </div>

        {/* Title */}
        <h3
          className={cn(
            "font-semibold text-[var(--text-primary)] tracking-tight",
            isCompact ? "text-base" : "text-xl sm:text-2xl"
          )}
        >
          {title}
        </h3>

        {/* Description */}
        {description && (
          <p
            className={cn(
              "mt-2 text-[var(--text-secondary)] leading-relaxed max-w-md",
              isCompact ? "text-xs" : "text-sm"
            )}
          >
            {description}
          </p>
        )}

        {/* Primary & Secondary Actions */}
        {(action || secondaryAction) && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {renderAction(action)}
            {renderAction(secondaryAction)}
          </div>
        )}

        {children}
      </motion.div>
    );
  }
);

EmptyState.displayName = "EmptyState";
