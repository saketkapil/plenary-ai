"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  Video,
  ChevronRight,
  Loader2,
  Calendar,
  Sparkles,
  X,
} from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { motion, AnimatePresence } from "motion/react";
import { api } from "@/lib/api";
import { Meeting } from "@/types";
import UserMenu from "./UserMenu";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "",
  "/meetings": "Meetings",
  "/about": "About Us",
  "/search": "Search & Intelligence",
  "/settings": "Settings",
  "/admin": "Admin Workspace",
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, toggleMobileNav } = useTheme();

  // Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Meeting[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const [showNotifications, setShowNotifications] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pageTitle =
    PAGE_TITLES[pathname] !== undefined
      ? PAGE_TITLES[pathname]
      : pathname.startsWith("/meetings/")
      ? "Meeting Details"
      : "Plenary AI";

  // Debounced search query
  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchTotal(0);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get<{ results: Meeting[]; total: number }>("/search", {
          params: { q: query, limit: 6 },
        });
        setSearchResults(data.results || []);
        setSearchTotal(data.total || 0);
      } catch (err) {
        console.error("Failed to search meetings:", err);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Click outside listener to close search dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcut: Cmd+K / Ctrl+K to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      }
      if (e.key === "Escape") {
        setIsSearchOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleSelectMeeting = (meetingId: number) => {
    setIsSearchOpen(false);
    setSearchQuery("");
    router.push(`/meetings/${meetingId}`);
  };

  return (
    <header className="h-[60px] bg-[var(--bg-header)] border-b border-[var(--border-color)] backdrop-blur-xl flex items-center justify-between px-4 sm:px-6 gap-3 sticky top-0 z-40 transition-colors duration-200">
      {/* Left: Mobile hamburger menu & Page Title */}
      <div className="flex items-center gap-3">
        <button
          onClick={toggleMobileNav}
          className="md:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] text-slate-300 hover:text-white transition-colors"
          aria-label="Toggle navigation drawer"
        >
          <Menu className="h-5 w-5" />
        </button>

        {pageTitle && (
          <h2 className="font-extrabold text-sm sm:text-base text-[var(--text-primary)] tracking-tight truncate max-w-[200px] sm:max-w-xs">
            {pageTitle}
          </h2>
        )}
      </div>

      {/* Center/Right: Search Bar & Actions */}
      <div className="flex items-center gap-2.5 ml-auto">
        {/* Search input with live dropdown */}
        <div ref={searchContainerRef} className="relative hidden sm:block w-48 md:w-64 lg:w-84 transition-[width] duration-300">
          <form onSubmit={handleSearchSubmit}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-amber-500/70 pointer-events-none" />
            <input
              ref={searchInputRef}
              id="header-search-input"
              type="text"
              placeholder="Search meetings..."
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-full pl-8 pr-12 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/25 focus:bg-[var(--bg-card)] transition-all duration-200"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchResults([]);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-amber-600 dark:text-amber-300/80 bg-amber-500/10 border border-amber-500/20 rounded pointer-events-none">
                ⌘K
              </kbd>
            )}
          </form>

          {/* ── Real-Time Search Dropdown Palette ───────────────────────────── */}
          <AnimatePresence>
            {isSearchOpen && searchQuery.trim().length > 0 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="absolute left-0 right-0 top-full mt-2 w-[340px] md:w-[420px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl shadow-stone-950/30 dark:shadow-black/70 backdrop-blur-2xl overflow-hidden z-50 text-[var(--text-primary)]"
              >
                {/* Header */}
                <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-modal)]/60 flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-700 dark:text-stone-300">
                    Matching Meetings ({searchTotal})
                  </span>
                  {isSearching && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-500">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Searching...</span>
                    </div>
                  )}
                </div>

                {/* Results list */}
                <div className="max-h-[320px] overflow-y-auto p-1.5 space-y-1 scrollbar-thin">
                  {searchResults.length > 0 ? (
                    searchResults.map((meeting) => (
                      <button
                        key={meeting.id}
                        type="button"
                        onClick={() => handleSelectMeeting(meeting.id)}
                        className="w-full text-left p-2.5 rounded-xl hover:bg-amber-500/10 dark:hover:bg-amber-950/25 border border-transparent hover:border-amber-500/25 transition-all flex items-start justify-between gap-3 group cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 group-hover:scale-105 transition-transform">
                            <Video className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-xs text-[var(--text-primary)] truncate group-hover:text-amber-500 transition-colors">
                              {meeting.title}
                            </h4>
                            {meeting.description && (
                              <p className="text-[11px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                                {meeting.description}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--text-muted)]">
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {new Date(meeting.created_at).toLocaleDateString([], {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </span>
                              <span>•</span>
                              <span className="capitalize font-medium text-emerald-600 dark:text-emerald-400">
                                {meeting.status}
                              </span>
                            </div>
                          </div>
                        </div>

                        <ChevronRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-1" />
                      </button>
                    ))
                  ) : !isSearching ? (
                    <div className="p-6 text-center space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        No meetings found
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        No meetings matched &quot;{searchQuery}&quot;. Try different keywords.
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* Footer */}
                <div className="p-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-modal)]/60 text-center">
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>View all matching results in Search & AI →</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Theme Toggle Button (Light/Dark mode) */}
        <motion.button
          id="theme-toggle-button"
          onClick={toggleTheme}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          transition={{ duration: 0.15 }}
          title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] hover:border-amber-500/35 hover:bg-amber-500/10 text-amber-400 transition-all cursor-pointer"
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

        {/* Notifications Icon & Dropdown */}
        <div className="relative">
          <motion.button
            onClick={() => setShowNotifications(!showNotifications)}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.15 }}
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-amber-200 hover:border-amber-500/35 hover:bg-amber-500/10 transition-colors cursor-pointer"
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
          </motion.button>

          <AnimatePresence>
            {showNotifications && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-[var(--bg-modal)] border border-amber-500/25 p-4 shadow-2xl shadow-red-950/40 backdrop-blur-2xl z-50"
              >
                <p className="font-serif font-bold text-xs text-[var(--text-primary)] mb-2">Notifications</p>
                <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                  No new notifications. Pipeline progress events appear in real-time on your dashboard.
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User Profile Menu */}
        <UserMenu />
      </div>
    </header>
  );
}
