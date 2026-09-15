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
  Search,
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
      const { data } = await api.post<Meeting>("/meetings", {
        title: title.trim(),
        description: description.trim() || undefined,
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
        className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-purple-950/20"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">Create New Meeting</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">Initialize a meeting workspace</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-purple-500/10 transition-colors cursor-pointer"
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
              Meeting Title <span className="text-purple-400">*</span>
            </label>
            <Input
              id="sidebar-create-meeting-title"
              type="text"
              placeholder="e.g. Weekly Strategy Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-purple-500 text-[var(--text-primary)]"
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
              className="bg-[var(--bg-input)] border-[var(--border-color)] focus:border-purple-500 text-[var(--text-primary)]"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
              className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-purple-500/10 hover:text-[var(--text-primary)]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className="flex-[2] bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold gap-2 shadow-lg shadow-purple-600/20"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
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
    { href: "/search", label: "Search & AI", icon: Search },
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
            className="flex items-center gap-2.5 text-decoration-none group"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center p-1.5 shadow-md shadow-purple-500/20 group-hover:scale-105 transition-transform">
              <Image src="/Logo.png" alt="Plenary" width={28} height={28} className="object-contain" />
            </div>
            <span className="font-extrabold text-base tracking-tight text-gradient-brand">
              Plenary AI
            </span>
          </Link>

          {/* Close button on mobile */}
          <button
            onClick={closeMobileNav}
            className="md:hidden rounded-lg p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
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
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.15 }}
              >
                <Link
                  href={item.href}
                  onClick={closeMobileNav}
                  className={`nav-item relative ${isActive ? "active font-semibold text-[var(--color-brand-light)]" : ""}`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="sidebar-active-indicator"
                      className="absolute inset-0 rounded-[var(--radius-md)] bg-[rgba(107,70,255,0.14)] border border-[rgba(107,70,255,0.28)] shadow-sm"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3 w-full">
                    <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
                    <span className="flex-1">{item.label}</span>
                    {isActive && <ChevronRight size={14} className="opacity-50" />}
                  </span>
                </Link>
              </motion.div>
            );
          })}

          {/* Divider */}
          <div className="h-px bg-[var(--border-color)] my-2" />

          {/* Create Meeting Quick Button */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.15 }}
            onClick={() => setShowCreateModal(true)}
            className="my-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 py-2.5 px-3 font-semibold text-xs text-white shadow-md shadow-purple-600/25 transition-shadow hover:shadow-purple-600/40 cursor-pointer"
          >
            <Plus size={15} />
            <span>Create Meeting</span>
          </motion.button>

          {/* Upload Meeting Action */}
          <motion.div
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.15 }}
          >
            <button
              onClick={() => {
                closeMobileNav();
                router.push("/meetings?upload=true");
              }}
              className="nav-item w-full text-left"
            >
              <Upload size={17} />
              <span className="flex-1">Upload Meeting</span>
            </button>
          </motion.div>

          {/* User Profile Mini Badge docked at bottom */}
          <div className="mt-auto pt-3 border-t border-[var(--border-color)]">
            <div className="p-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center font-bold text-xs text-white flex-shrink-0 shadow-sm">
                  {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {user?.full_name || "Plenary User"}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)] truncate">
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
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors flex-shrink-0 cursor-pointer"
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
