"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  shimmerSize?: string;
  borderRadius?: string;
  background?: string;
  className?: string;
  children?: React.ReactNode;
}

const ShimmerButton = React.forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  (
    {
      shimmerColor = "rgba(255, 255, 255, 0.25)",
      shimmerSize = "0.05em",
      borderRadius = "12px",
      background = "linear-gradient(135deg, var(--color-brand-primary) 0%, var(--color-brand-secondary) 100%)",
      className,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        className={cn(
          "relative inline-flex h-10 items-center justify-center overflow-hidden rounded-xl px-5 font-semibold text-sm text-white transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-red-950/40 hover:shadow-amber-500/25 cursor-pointer border border-amber-500/30",
          className
        )}
        style={{
          background,
        }}
        {...props}
      >
        {/* Crisp, solid white readable content always on top */}
        <div className="relative z-10 flex items-center justify-center gap-2 text-white font-semibold">
          {children}
        </div>

        {/* Subtle, premium light sweep sheen (never washes out text) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(
              110deg,
              transparent 30%,
              rgba(255, 255, 255, 0.22) 50%,
              transparent 70%
            )`,
            backgroundSize: "200% 100%",
            animation: "shimmer-gleam 2.5s infinite linear",
          }}
        />

        <style>{`
          @keyframes shimmer-gleam {
            0% {
              background-position: 200% 0;
            }
            100% {
              background-position: -200% 0;
            }
          }
        `}</style>
      </button>
    );
  }
);

ShimmerButton.displayName = "ShimmerButton";

export { ShimmerButton };
