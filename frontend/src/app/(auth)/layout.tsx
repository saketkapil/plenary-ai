"use client";

import { ReactNode } from "react";
import { AuthProvider } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { ShieldCheck, Sun, Moon } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

function AuthLayoutContent({ children }: { children: ReactNode }) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between items-center overflow-x-hidden bg-[#FAF7F5] dark:bg-[#090A0F] text-stone-900 dark:text-slate-100 selection:bg-amber-500/30 selection:text-amber-900 dark:selection:text-amber-200 transition-colors duration-250">
      {/* ── Layer 1: Base Radial Lighting & Ambient Executive Glows ────────── */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Top Center Spotlight */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] opacity-70"
          style={{
            background:
              theme === "dark"
                ? "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(217, 119, 6, 0.10) 0%, rgba(185, 28, 28, 0.04) 50%, transparent 80%)"
                : "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(217, 119, 6, 0.08) 0%, rgba(155, 44, 44, 0.04) 50%, transparent 80%)",
          }}
        />

        {/* Left Warm Amber Aura */}
        <div
          className="absolute top-[20%] -left-[150px] w-[500px] h-[500px] rounded-full bg-amber-500/[0.06] dark:bg-amber-600/[0.04] blur-[90px] will-change-transform"
          style={{ transform: "translate3d(0,0,0)" }}
        />

        {/* Right Wine Burgundy Aura */}
        <div
          className="absolute top-[30%] -right-[150px] w-[550px] h-[550px] rounded-full bg-red-700/[0.04] dark:bg-[#9b2c2c]/[0.05] blur-[90px] will-change-transform"
          style={{ transform: "translate3d(0,0,0)" }}
        />

        {/* Bottom Depth Glow */}
        <div
          className="absolute -bottom-[200px] left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-amber-900/[0.03] dark:bg-stone-950/60 blur-[90px] will-change-transform"
          style={{ transform: "translate3d(0,0,0)" }}
        />
      </div>

      {/* ── Layer 2: Precision Architectural Grid with Radial Fade Mask ───── */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-40 dark:opacity-40"
        style={{
          backgroundImage:
            theme === "dark"
              ? `linear-gradient(to right, rgba(217, 119, 6, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(217, 119, 6, 0.06) 1px, transparent 1px)`
              : `linear-gradient(to right, rgba(180, 83, 9, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(180, 83, 9, 0.08) 1px, transparent 1px)`,
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse 65% 55% at 50% 45%, #000 30%, transparent 80%)",
          WebkitMaskImage: "radial-gradient(ellipse 65% 55% at 50% 45%, #000 30%, transparent 80%)",
        }}
      />

      {/* ── Top Bar with Theme Toggle ────────────────────────────────────────── */}
      <header className="relative z-20 w-full px-6 py-4 flex items-center justify-between border-b border-[#F5E8D2] dark:border-amber-500/20 bg-white/40 dark:bg-transparent backdrop-blur-md transition-colors">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#9b2c2c] via-[#7f1d1d] to-[#b45309] border border-amber-500/40 flex items-center justify-center shadow-md shadow-red-950/20">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            >
              <path
                d="M4 10V14M8 6V18M12 3V21M16 7V17M20 11V13"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="18" cy="5" r="1.5" fill="#fef3c7" />
            </svg>
          </div>
          <span className="font-serif font-bold text-base tracking-wide text-gradient-brand leading-none">
            Plenary AI
          </span>
        </div>

        {/* Theme Toggle Button */}
        <motion.button
          id="auth-theme-toggle"
          onClick={toggleTheme}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          transition={{ duration: 0.15 }}
          title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/80 dark:bg-stone-900/80 border border-[#F5E8D2] dark:border-amber-500/25 hover:border-amber-500/40 hover:bg-amber-500/10 text-amber-800 dark:text-amber-400 transition-all cursor-pointer shadow-sm"
          aria-label="Toggle theme"
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === "dark" ? (
              <motion.div
                key="sun"
                initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
              >
                <Sun className="h-4 w-4 text-amber-400" />
              </motion.div>
            ) : (
              <motion.div
                key="moon"
                initial={{ rotate: 90, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: -90, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
              >
                <Moon className="h-4 w-4 text-amber-700" />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.button>
      </header>

      {/* ── Main Auth Card Container ───────────────────────────────────────── */}
      <main className="relative z-10 w-full flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        {children}
      </main>

      {/* ── Enterprise Trust & Security Footer ─────────────────────────────── */}
      <footer className="relative z-10 w-full py-5 px-4 flex flex-col sm:flex-row items-center justify-center gap-3 text-xs text-stone-600 dark:text-stone-400 border-t border-[#F5E8D2] dark:border-amber-500/20 bg-white/70 dark:bg-[#151311]/90 backdrop-blur-sm transition-colors">
        <div className="flex items-center gap-1.5 text-stone-700 dark:text-stone-300 font-medium">
          <ShieldCheck className="h-4 w-4 text-amber-700 dark:text-amber-500/80" />
          <span>Enterprise-grade AES-256 encryption</span>
        </div>
        <span className="hidden sm:inline text-stone-400 dark:text-stone-700">•</span>
        <span>SOC-2 Type II Compliant</span>
        <span className="hidden sm:inline text-stone-400 dark:text-stone-700">•</span>
        <span>© {new Date().getFullYear()} Plenary AI Inc. All rights reserved.</span>
      </footer>
    </div>
  );
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AuthLayoutContent>{children}</AuthLayoutContent>
    </AuthProvider>
  );
}
