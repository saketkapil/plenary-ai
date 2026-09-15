"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, Bell, Sun, Moon, Menu } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { motion, AnimatePresence } from "motion/react";
import UserMenu from "./UserMenu";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "",
  "/meetings": "Meetings",
  "/search": "Search & Intelligence",
  "/settings": "Settings",
  "/admin": "Admin Workspace",
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, toggleMobileNav } = useTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);

  const pageTitle =
    PAGE_TITLES[pathname] !== undefined
      ? PAGE_TITLES[pathname]
      : pathname.startsWith("/meetings/")
      ? "Meeting Details"
      : "Plenary AI";

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery("");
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
        {/* Search input (hidden on extra-small screens, expands on tablet+) */}
        <form onSubmit={handleSearch} className="relative hidden sm:block w-48 md:w-64 lg:w-80 transition-[width] duration-300">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)] pointer-events-none" />
          <input
            id="header-search-input"
            type="text"
            placeholder="Search meetings..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-full pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-color)] focus:bg-[var(--bg-card)] transition-all duration-200"
          />
        </form>

        {/* Theme Toggle Button (Light/Dark mode) */}
        <motion.button
          id="theme-toggle-button"
          onClick={toggleTheme}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          transition={{ duration: 0.15 }}
          title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] text-amber-400 dark:text-amber-400 transition-colors cursor-pointer"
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
                <Sun className="h-4 w-4" />
              </motion.div>
            ) : (
              <motion.div
                key="moon"
                initial={{ rotate: 90, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: -90, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
              >
                <Moon className="h-4 w-4 text-purple-600" />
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
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-purple-500/10 transition-colors cursor-pointer"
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
                className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-[var(--bg-modal)] border border-[var(--border-color)] p-4 shadow-2xl backdrop-blur-2xl z-50"
              >
                <p className="font-bold text-xs text-[var(--text-primary)] mb-2">Notifications</p>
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
