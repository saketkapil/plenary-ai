"use client";

import * as React from "react";
import { motion } from "motion/react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastType = "error" | "success" | "info" | "warning";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastProps {
  id?: string;
  title?: string;
  message: string;
  type?: ToastType;
  onClose: () => void;
  duration?: number;
  action?: ToastAction;
  className?: string;
}

const variantStyles: Record<
  ToastType,
  {
    border: string;
    bg: string;
    accent: string;
    icon: React.ReactNode;
    progress: string;
  }
> = {
  error: {
    border: "border-rose-500/30",
    bg: "bg-slate-900/95 dark:bg-rose-950/40",
    accent: "text-rose-400",
    icon: <AlertCircle className="h-5 w-5 text-rose-400 flex-shrink-0" />,
    progress: "bg-rose-500",
  },
  warning: {
    border: "border-amber-500/30",
    bg: "bg-slate-900/95 dark:bg-amber-950/40",
    accent: "text-amber-400",
    icon: <AlertTriangle className="h-5 w-5 text-amber-400 flex-shrink-0" />,
    progress: "bg-amber-500",
  },
  success: {
    border: "border-emerald-500/30",
    bg: "bg-slate-900/95 dark:bg-emerald-950/40",
    accent: "text-emerald-400",
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-400 flex-shrink-0" />,
    progress: "bg-emerald-500",
  },
  info: {
    border: "border-purple-500/30",
    bg: "bg-slate-900/95 dark:bg-purple-950/40",
    accent: "text-purple-400",
    icon: <Info className="h-5 w-5 text-purple-400 flex-shrink-0" />,
    progress: "bg-purple-500",
  },
};

export function Toast({
  title,
  message,
  type = "error",
  onClose,
  duration = 4000,
  action,
  className,
}: ToastProps) {
  const [progress, setProgress] = React.useState(100);
  const style = variantStyles[type];

  React.useEffect(() => {
    if (duration <= 0) return;

    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remaining);

      if (remaining === 0) {
        clearInterval(interval);
        onClose();
      }
    }, 20);

    return () => clearInterval(interval);
  }, [duration, onClose]);

  return (
    <motion.div
      initial={{ opacity: 0, y: -16, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      className={cn(
        "fixed top-5 right-5 z-[9999] flex w-full max-w-sm flex-col overflow-hidden rounded-xl border backdrop-blur-xl shadow-2xl transition-all duration-200",
        style.bg,
        style.border,
        className
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3 p-4">
        {style.icon}
        <div className="flex-1 min-w-0 pt-0.5">
          {title && (
            <p className="text-sm font-semibold text-slate-100">{title}</p>
          )}
          <p className="text-sm text-slate-300 leading-snug break-words">
            {message}
          </p>
          {action && (
            <button
              onClick={action.onClick}
              className={cn(
                "mt-2 text-xs font-semibold hover:underline focus:outline-none",
                style.accent
              )}
            >
              {action.label}
            </button>
          )}
        </div>
        <button
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors focus:outline-none"
          aria-label="Close notification"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {duration > 0 && (
        <div className="h-0.5 w-full bg-slate-800">
          <div
            className={cn("h-full transition-all duration-75", style.progress)}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </motion.div>
  );
}

export default Toast;
