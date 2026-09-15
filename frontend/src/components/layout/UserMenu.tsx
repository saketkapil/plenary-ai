"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { Settings, LogOut, ChevronDown, User as UserIcon } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function UserMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const initial = user?.full_name?.charAt(0)?.toUpperCase() || "U";
  const firstName = user?.full_name?.split(" ")[0] || "User";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={dropdownRef} className="relative">
      <motion.button
        id="user-profile-menu-button"
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        transition={{ duration: 0.15 }}
        className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] hover:border-amber-500/40 hover:bg-amber-500/10 transition-colors cursor-pointer"
      >
        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#9b2c2c] to-[#b45309] border border-amber-400/40 flex items-center justify-center text-amber-100 font-bold text-xs shadow-sm">
          {initial}
        </div>
        <span className="hidden sm:inline text-xs font-semibold text-[var(--text-primary)] max-w-[90px] truncate">
          {firstName}
        </span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="h-3.5 w-3.5 text-amber-400/70" />
        </motion.div>
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 5 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 5 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-[var(--bg-modal)] border border-amber-500/25 p-2 shadow-2xl shadow-red-950/40 backdrop-blur-2xl z-50 divide-y divide-amber-500/10"
          >
            {/* Header info */}
            <div className="px-3 py-2">
              <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                {user?.full_name || "Plenary User"}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                {user?.email}
              </p>
            </div>

            {/* Menu links */}
            <div className="py-1 space-y-0.5">
              <button
                onClick={() => {
                  setIsOpen(false);
                  router.push("/settings");
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-amber-200 hover:bg-amber-500/10 transition-colors text-left cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-amber-400" />
                <span>Settings & Preferences</span>
              </button>

              <button
                onClick={() => {
                  setIsOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition-colors text-left cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
