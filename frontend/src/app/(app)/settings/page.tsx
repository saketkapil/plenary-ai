"use client";

import { useState } from "react";
import Image from "next/image";
import { useAuth } from "@/contexts/AuthContext";
import {
  User,
  Mail,
  Calendar,
  Shield,
  LogOut,
  Sparkles,
  Sliders,
  CheckCircle2,
  HardDrive,
  Cpu,
  Key,
} from "lucide-react";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion, AnimatePresence } from "motion/react";

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [activeSettingsTab, setActiveSettingsTab] = useState<"profile" | "preferences" | "about">("profile");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Settings", href: "/settings", isActive: true },
        ]}
      />

      {/* Header */}
      <BlurFade delay={0.02} inView={false}>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Account & Settings
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Manage your profile, workspace preferences, and AI pipeline configurations
          </p>
        </div>
      </BlurFade>

      {/* Tabs */}
      <BlurFade delay={0.05} inView={false}>
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] pb-1 relative">
          {[
            { id: "profile", label: "Profile & Account", icon: User },
            { id: "preferences", label: "AI & Pipeline", icon: Sliders },
            { id: "about", label: "Platform Info", icon: Sparkles },
          ].map((tab) => {
            const isActive = activeSettingsTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSettingsTab(tab.id as any)}
                className={`relative flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? "text-purple-300"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-purple-500/5"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="settings-tab-active-indicator"
                    className="absolute inset-0 rounded-lg bg-purple-600/15 border border-purple-500/30 shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon className={`h-3.5 w-3.5 ${isActive ? "text-purple-400" : "text-[var(--text-muted)]"}`} />
                  <span>{tab.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </BlurFade>

      {/* Tab Contents */}
      <AnimatePresence mode="wait">
        {activeSettingsTab === "profile" && (
          <motion.div
            key="settings-profile"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div className="space-y-6">
            {/* User Profile Card */}
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 backdrop-blur-md space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-extrabold text-2xl shadow-lg shadow-purple-600/30">
                  {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">{user?.full_name || "Plenary User"}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Role: <span className="text-purple-400 font-semibold capitalize">{user?.role || "Member"}</span>
                  </p>
                </div>
              </div>

              {/* Account details grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <Mail className="h-4 w-4 text-purple-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[var(--text-muted)]">Email Address</p>
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{user?.email || "—"}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <Calendar className="h-4 w-4 text-purple-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[var(--text-muted)]">Member Since</p>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {user?.created_at
                        ? new Date(user.created_at).toLocaleDateString("en-US", {
                            month: "long",
                            year: "numeric",
                          })
                        : "Current Active User"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <Shield className="h-4 w-4 text-purple-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[var(--text-muted)]">Account ID</p>
                    <p className="text-xs font-mono font-semibold text-[var(--text-primary)]">
                      {user?.id ? `#${user.id}` : "#1001"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <Key className="h-4 w-4 text-emerald-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[var(--text-muted)]">Session Status</p>
                    <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Authenticated & Secure
                    </p>
                  </div>
                </div>
              </div>

              {/* Sign out section */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Active Session</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Sign out of your Plenary AI workspace</p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={logout}
                  className="gap-2 text-xs"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}

        {/* Tab: Preferences */}
        {activeSettingsTab === "preferences" && (
          <motion.div
            key="settings-preferences"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-5 shadow-sm">
              <h3 className="font-bold text-base text-[var(--text-primary)]">AI Model & Pipeline Engine</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Default engine settings used for transcription, diarization, and intelligence synthesis
              </p>

              <div className="space-y-3 pt-2">
                {[
                  {
                    title: "Whisper Transcription Engine",
                    desc: "OpenAI Whisper Large-v3 with multi-language detection",
                    status: "Active (GPU Optimized)",
                  },
                  {
                    title: "Speaker Diarization Pipeline",
                    desc: "PyAnnote Audio multi-speaker clustering and identification",
                    status: "Active",
                  },
                  {
                    title: "Semantic Vector Search",
                    desc: "Embedding model with vector cosine similarity for instant context retrieval",
                    status: "Active",
                  },
                  {
                    title: "Visual OCR Engine",
                    desc: "Tesseract OCR & frame extraction for slide/presentation recognition",
                    status: "Active",
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]"
                  >
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400 self-start sm:self-auto">
                      <CheckCircle2 className="h-3 w-3" />
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* Tab: Platform Info */}
        {activeSettingsTab === "about" && (
          <motion.div
            key="settings-about"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center p-1.5 shadow-md shadow-purple-500/20">
                  <Image src="/Logo.png" alt="Plenary" width={32} height={32} className="object-contain" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[var(--text-primary)]">Plenary AI</h3>
                  <p className="text-xs text-purple-400">Enterprise Meeting Intelligence Platform</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <Cpu className="h-4 w-4 text-purple-400" />
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">Frontend Architecture</p>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Next.js 16 + React 19 (Turbopack)</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <HardDrive className="h-4 w-4 text-purple-400" />
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">Design System</p>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Tailwind CSS + shadcn/ui</p>
                  </div>
                </div>
              </div>

              <div className="pt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                Plenary AI processes meeting recordings into structured transcripts, key decisions, action items,
                and interactive conversational intelligence.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
