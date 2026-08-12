"use client";

import React, { useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastType = "error" | "success" | "info";

export interface ToastProps {
  message: string;
  type?: ToastType;
  onClose: () => void;
  duration?: number;
}

export default function Toast({ message, type = "error", onClose, duration = 4000 }: ToastProps) {
  useEffect(() => {
    if (duration > 0) {
      const timer = setTimeout(() => {
        onClose();
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [onClose, duration]);

  const stylesMap: Record<ToastType, { border: string; bg: string; color: string; icon: React.ReactNode }> = {
    error: {
      border: "rgba(248, 113, 113, 0.3)",
      bg: "rgba(30, 15, 25, 0.9)",
      color: "#FCA5A5",
      icon: <AlertCircle size={18} style={{ color: "#F87171", flexShrink: 0 }} />,
    },
    success: {
      border: "rgba(52, 211, 153, 0.3)",
      bg: "rgba(15, 30, 25, 0.9)",
      color: "#6EE7B7",
      icon: <CheckCircle2 size={18} style={{ color: "#34D399", flexShrink: 0 }} />,
    },
    info: {
      border: "rgba(96, 165, 250, 0.3)",
      bg: "rgba(15, 25, 40, 0.9)",
      color: "#93C5FD",
      icon: <Info size={18} style={{ color: "#60A5FA", flexShrink: 0 }} />,
    },
  };

  const style = stylesMap[type];

  return (
    <div
      style={{
        position: "fixed",
        top: "1.5rem",
        right: "1.5rem",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        gap: "0.75rem",
        padding: "0.875rem 1.25rem",
        borderRadius: "14px",
        background: style.bg,
        border: `1px solid ${style.border}`,
        color: style.color,
        backdropFilter: "blur(16px)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
        maxWidth: "400px",
        fontSize: "0.875rem",
        lineHeight: "1.4",
        animation: "toastSlideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      {style.icon}
      <span style={{ flex: 1 }}>{message}</span>
      <button
        onClick={onClose}
        style={{
          background: "none",
          border: "none",
          color: "var(--text-muted, #94A3B8)",
          cursor: "pointer",
          padding: "2px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "6px",
          transition: "color 0.2s",
        }}
        aria-label="Close notification"
      >
        <X size={16} />
      </button>

      <style>{`
        @keyframes toastSlideIn {
          from { opacity: 0; transform: translateY(-12px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}
