"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { motion } from "motion/react";
import {
  BarChart3,
  Users,
  Video,
  Cpu,
  Brain,
  HeartPulse,
  ShieldAlert,
} from "lucide-react";

const adminTabs = [
  { href: "/admin", label: "Overview", icon: BarChart3 },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/meetings", label: "Meetings", icon: Video },
  { href: "/admin/processing", label: "Processing", icon: Cpu },
  { href: "/admin/ai-usage", label: "AI Usage", icon: Brain },
  { href: "/admin/health", label: "System Health", icon: HeartPulse },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();

  const isAdmin = user?.role === "admin" || user?.is_admin;

  // 403 Access Denied for non-admin users
  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-md"
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-red-900/40 to-red-950/60 border border-red-500/30 shadow-xl shadow-red-950/40">
            <ShieldAlert className="h-10 w-10 text-red-400" />
          </div>
          <h1 className="font-serif text-3xl font-bold text-[var(--text-primary)] mb-3">
            Access Denied
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
            You do not have administrator privileges to access this area.
            Contact your system administrator if you believe this is an error.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-red-950/40 border border-amber-500/35 transition-all"
          >
            Return to Dashboard
          </Link>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Admin Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Admin Panel
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Platform management & monitoring
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/5">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
            Admin
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="relative">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-hide">
          {adminTabs.map((tab) => {
            const isActive =
              tab.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(tab.href);
            const Icon = tab.icon;

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 ${
                  isActive
                    ? "text-amber-800 dark:text-amber-200"
                    : "text-[var(--text-secondary)] hover:text-amber-900 dark:hover:text-amber-100 hover:bg-amber-500/5"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="admin-tab-indicator"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-red-100/80 via-amber-50/50 to-transparent dark:from-red-900/30 dark:via-amber-900/20 dark:to-transparent border border-amber-500/30 dark:border-amber-500/35 shadow-[0_0_12px_rgba(217,119,6,0.1)]"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon
                    size={15}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    className={
                      isActive
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-[var(--text-muted)]"
                    }
                  />
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
        <div className="h-px bg-gradient-to-r from-transparent via-[var(--border-color)] to-transparent" />
      </div>

      {/* Page Content */}
      {children}
    </div>
  );
}
