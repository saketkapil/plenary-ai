"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { api, getErrorMessage } from "@/lib/api";
import { Meeting } from "@/types";
import {
  LayoutDashboard,
  Video,
  Info,
  Settings,
  LogOut,
  ChevronRight,
  Plus,
  X,
  Loader2,
  Upload,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "motion/react";

// ── Modal Component for Sidebar Create Meeting ─────────────────────────────────
function SidebarCreateMeetingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (meeting: Meeting) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [expectedSpeakers, setExpectedSpeakers] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    setError("");
    setIsLoading(true);
    try {
      const parsedSpeakers = expectedSpeakers ? parseInt(expectedSpeakers, 10) : undefined;
      const { data } = await api.post<Meeting>("/meetings", {
        title: title.trim(),
        description: description.trim() || undefined,
        expected_speakers: parsedSpeakers && !isNaN(parsedSpeakers) && parsedSpeakers > 0 ? parsedSpeakers : undefined,
      });
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-red-950/40"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-serif text-lg font-bold text-[var(--text-primary)]">Create New Meeting</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">Initialize a meeting workspace</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-amber-200 hover:bg-amber-500/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Meeting Title <span className="text-amber-400">*</span>
            </label>
            <Input
              id="sidebar-create-meeting-title"
              type="text"
              placeholder="e.g. Weekly Strategy Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Description (optional)
            </label>
            <Input
              id="sidebar-create-meeting-desc"
              type="text"
              placeholder="Brief agenda or objective"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Expected speakers (optional)
            </label>
            <Input
              id="sidebar-create-meeting-expected-speakers"
              type="number"
              min="1"
              max="50"
              placeholder="Auto-detect"
              value={expectedSpeakers}
              onChange={(e) => setExpectedSpeakers(e.target.value)}
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-amber-500 text-[var(--text-primary)]"
            />
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Leave blank to automatically detect the number of speakers.
            </p>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
              className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-amber-500/10 hover:text-[var(--text-primary)]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className="flex-[2] bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold gap-2 shadow-lg shadow-red-950/40 border border-amber-500/35"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 text-amber-200" />
                  Create Meeting
                </>
              )}
            </Button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const { isMobileNavOpen, setIsMobileNavOpen } = useTheme();
  const [showCreateModal, setShowCreateModal] = useState(false);

  const handleCreated = (meeting: Meeting) => {
    queryClient.invalidateQueries({ queryKey: ["meetings"] });
    setShowCreateModal(false);
    setIsMobileNavOpen(false);
    router.push(`/meetings/${meeting.id}`);
  };

  const closeMobileNav = () => {
    setIsMobileNavOpen(false);
  };

  const navItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/meetings", label: "Meetings", icon: Video },
    { href: "/about", label: "About Us", icon: Info },
    { href: "/settings", label: "Settings", icon: Settings },
    ...((user?.role === "admin" || user?.is_admin) ? [{ href: "/admin", label: "Admin", icon: Wrench }] : []),
  ];

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      <AnimatePresence>
        {isMobileNavOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeMobileNav}
            className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      {/* Main Sidebar Aside (Fixed on desktop, drawer on mobile) */}
      <aside
        className={`fixed left-0 top-0 bottom-0 z-50 w-[240px] min-h-screen bg-[var(--bg-sidebar)] border-r border-[var(--border-color)] backdrop-blur-2xl flex flex-col transition-all duration-300 ${
          isMobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Logo Header */}
        <div className="p-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <Link
            href="/dashboard"
            onClick={closeMobileNav}
            className="flex items-center gap-3 text-decoration-none group"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9b2c2c] via-[#7f1d1d] to-[#b45309] border border-amber-500/40 flex items-center justify-center shadow-md shadow-red-950/40 group-hover:scale-105 group-hover:border-amber-400 transition-all duration-200">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 text-amber-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
            <div className="flex flex-col">
              <span className="font-serif font-bold text-base tracking-wide text-gradient-brand leading-none">
                Plenary AI
              </span>
              <span className="text-[9px] uppercase tracking-[0.2em] text-amber-700/90 dark:text-amber-400/80 font-bold mt-1 font-mono">
                Executive Suite
              </span>
            </div>
          </Link>

          {/* Close button on mobile */}
          <button
            onClick={closeMobileNav}
            className="md:hidden rounded-lg p-1 text-stone-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <motion.div
                key={item.href}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.15 }}
              >
                <Link
                  href={item.href}
                  onClick={closeMobileNav}
                  className={`nav-item relative transition-all duration-200 ${
                    isActive
                      ? "font-semibold text-amber-800 dark:text-amber-200"
                      : "text-[var(--text-secondary)] hover:text-amber-900 dark:hover:text-amber-100 hover:bg-amber-500/5"
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="sidebar-active-indicator"
                      className="absolute inset-0 rounded-[var(--radius-md)] bg-gradient-to-r from-red-100/80 via-amber-50/50 to-transparent dark:from-red-900/30 dark:via-amber-900/20 dark:to-transparent border border-amber-500/30 dark:border-amber-500/35 shadow-[0_0_15px_rgba(217,119,6,0.12)]"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3 w-full">
                    <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} className={isActive ? "text-amber-600 dark:text-amber-400" : "text-[var(--text-muted)] group-hover:text-amber-500"} />
                    <span className="flex-1">{item.label}</span>
                    {isActive && <ChevronRight size={14} className="text-amber-600 dark:text-amber-400/80" />}
                  </span>
                </Link>
              </motion.div>
            );
          })}

          {/* Divider */}
          <div className="h-px bg-gradient-to-r from-transparent via-[var(--border-color)] to-transparent my-2" />

          {/* Create Meeting Quick Button (Elegant Luxury Shimmer Gradient) */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15 }}
            onClick={() => setShowCreateModal(true)}
            className="my-1.5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] py-2.5 px-3 font-semibold text-xs text-white shadow-md shadow-red-950/40 hover:shadow-amber-500/20 border border-amber-500/35 transition-all cursor-pointer"
          >
            <Plus size={15} className="text-amber-200" />
            <span className="tracking-wide">Create Meeting</span>
          </motion.button>

          {/* User Profile Mini Badge docked at bottom */}
          <div className="mt-auto pt-3 border-t border-[var(--border-color)]">
            <div className="p-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-amber-500/35 hover:bg-[var(--bg-card-hover)] transition-all flex items-center justify-between gap-2.5 group">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="relative">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#9b2c2c] to-[#b45309] border border-amber-400/40 flex items-center justify-center font-bold text-xs text-amber-100 flex-shrink-0 shadow-sm">
                    {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[var(--bg-sidebar)] shadow-xs" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[var(--text-primary)] truncate group-hover:text-amber-800 dark:group-hover:text-amber-200 transition-colors">
                    {user?.full_name || "Plenary User"}
                  </p>
                  <p className="text-[10px] text-stone-600 dark:text-stone-400 truncate">
                    {user?.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  closeMobileNav();
                  logout();
                }}
                title="Sign Out"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors flex-shrink-0 cursor-pointer"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </nav>
      </aside>

      {/* Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <SidebarCreateMeetingModal
            onClose={() => setShowCreateModal(false)}
            onCreated={handleCreated}
          />
        )}
      </AnimatePresence>
    </>
  );
}
