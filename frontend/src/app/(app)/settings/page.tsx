"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api, getErrorMessage } from "@/lib/api";
import {
  User,
  Sliders,
  CheckCircle2,
  X,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion, AnimatePresence } from "motion/react";
import Card from "@/components/ProfileCard";

export default function SettingsPage() {
  const { user, logout, refreshUser } = useAuth();
  const [activeSettingsTab, setActiveSettingsTab] = useState<"profile" | "preferences">("profile");

  // Profile Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState("");

  // General & Company Profile Fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [timezone, setTimezone] = useState("UTC+05:30 (India Standard Time)");
  const [avatar, setAvatar] = useState<string | null>(null);

  // Initialize fields from user & localStorage
  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "Admin User");
      setEmail(user.email || "admin@example.com");

      const savedCompany = localStorage.getItem(`plenary_company_${user.id}`);
      const savedJobTitle = localStorage.getItem(`plenary_jobTitle_${user.id}`);
      const savedDept = localStorage.getItem(`plenary_dept_${user.id}`);
      const savedTimezone = localStorage.getItem(`plenary_timezone_${user.id}`);
      const savedAvatar = localStorage.getItem(`plenary_avatar_${user.id}`);

      if (savedCompany) setCompanyName(savedCompany);
      else setCompanyName("Plenary Executive Systems");

      if (savedJobTitle) setJobTitle(savedJobTitle);
      else setJobTitle("Executive Administrator");

      if (savedDept) setDepartment(savedDept);
      else setDepartment("Executive Strategy");

      if (savedTimezone) setTimezone(savedTimezone);
      if (savedAvatar) setAvatar(savedAvatar);
    }
  }, [user]);

  const handleAvatarChange = (newAvatar: string) => {
    setAvatar(newAvatar);
    if (user?.id) {
      localStorage.setItem(`plenary_avatar_${user.id}`, newAvatar);
    }
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!fullName.trim()) {
      setError("Full Name cannot be empty.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      // 1. Update backend user profile
      await api.patch("/me", {
        full_name: fullName.trim(),
        email: email.trim(),
      });

      // 2. Persist extended organization fields locally
      if (user?.id) {
        localStorage.setItem(`plenary_company_${user.id}`, companyName.trim());
        localStorage.setItem(`plenary_jobTitle_${user.id}`, jobTitle.trim());
        localStorage.setItem(`plenary_dept_${user.id}`, department.trim());
        localStorage.setItem(`plenary_timezone_${user.id}`, timezone);
      }

      if (refreshUser) {
        await refreshUser();
      }

      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setError("");
    if (user) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
      const savedCompany = localStorage.getItem(`plenary_company_${user.id}`);
      const savedJobTitle = localStorage.getItem(`plenary_jobTitle_${user.id}`);
      const savedDept = localStorage.getItem(`plenary_dept_${user.id}`);
      const savedTimezone = localStorage.getItem(`plenary_timezone_${user.id}`);
      if (savedCompany) setCompanyName(savedCompany);
      if (savedJobTitle) setJobTitle(savedJobTitle);
      if (savedDept) setDepartment(savedDept);
      if (savedTimezone) setTimezone(savedTimezone);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 pt-2 px-4 sm:px-6">
      {/* Tabs */}
      <BlurFade delay={0.04} inView={false}>
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] pb-1 relative">
          {[
            { id: "profile", label: "Profile & Organization", icon: User },
            { id: "preferences", label: "AI & Pipeline Engine", icon: Sliders },
          ].map((tab) => {
            const isActive = activeSettingsTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveSettingsTab(tab.id as any);
                  setIsEditing(false);
                }}
                className={`relative flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isActive
                    ? "text-[#9b2c2c] dark:text-amber-200 font-bold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-amber-500/5"
                  }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="settings-tab-active-indicator"
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-red-100/80 via-amber-50/50 to-transparent dark:from-red-900/30 dark:via-amber-900/20 dark:to-transparent border border-amber-500/35 shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon
                    className={`h-4 w-4 ${isActive ? "text-amber-600 dark:text-amber-400" : "text-[var(--text-muted)]"
                      }`}
                  />
                  <span>{tab.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </BlurFade>

      {/* Feedback Alerts */}
      <AnimatePresence>
        {saveSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-center gap-2 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-semibold"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 flex-shrink-0" />
            <span>Profile and organization details successfully updated!</span>
          </motion.div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-center gap-2 p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-semibold"
          >
            <X className="h-4 w-4 text-rose-400 flex-shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tab Contents */}
      <AnimatePresence mode="wait">
        {/* ── TAB: PROFILE & ACCOUNT ── */}
        {activeSettingsTab === "profile" && (
          <motion.div
            key="settings-profile"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {/* Unified Profile & Workspace Details Card with Active Session */}
            <div className="flex justify-center w-full mt-4 sm:mt-8">
              <Card
                name={fullName || "Admin User"}
                role={jobTitle || "Executive Administrator"}
                company={companyName || "Plenary Executive Systems"}
                badge1="EXECUTIVE ADMIN"
                badge2="Active Workspace"
                avatarInitial={(fullName || "Admin User").charAt(0).toUpperCase()}
                avatar={avatar}
                onAvatarChange={handleAvatarChange}
                email={email || "admin@example.com"}
                department={department || "Executive Strategy"}
                timezone={timezone || "UTC+05:30 (India Standard Time)"}
                memberSince="July 2026"
                isEditing={isEditing}
                isSaving={isSaving}
                onEdit={() => setIsEditing(!isEditing)}
                onSave={handleSaveProfile}
                onCancel={() => setIsEditing(false)}
                onChangeEmail={setEmail}
                onChangeCompany={setCompanyName}
                onChangeRole={setJobTitle}
                onChangeDepartment={setDepartment}
                onChangeTimezone={setTimezone}
                onSignOut={logout}
              />
            </div>
          </motion.div>
        )}

        {/* ── TAB: AI & PIPELINE ENGINE ── */}
        {activeSettingsTab === "preferences" && (
          <motion.div
            key="settings-preferences"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-7 space-y-5 shadow-sm">
              <div>
                <h3 className="font-bold text-base text-[var(--text-primary)] font-serif">AI Engine & Model Configurations</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Real-time pipeline modules responsible for transcription, diarization, and multi-agent intelligence extraction
                </p>
              </div>

              <div className="space-y-3 pt-2">
                {[
                  {
                    title: "Whisper Neural Transcription Engine",
                    desc: "OpenAI Whisper Large-v3 with multi-lingual audio decoding and timestamp synchronization",
                    status: "Active (GPU Accelerated)",
                  },
                  {
                    title: "Speaker Diarization Pipeline",
                    desc: "PyAnnote Audio multi-participant clustering and speech segment attribution",
                    status: "Active",
                  },
                  {
                    title: "Multi-Agent Supervisor & Extraction Swarm",
                    desc: "LangGraph autonomous agent collective for executive synthesis, action items, and risk scoring",
                    status: "Active (LPU Optimized)",
                  },
                  {
                    title: "Semantic Vector Search & Embeddings",
                    desc: "High-dimensional embeddings with cosine similarity for instant RAG question answering",
                    status: "Active",
                  },
                  {
                    title: "Visual OCR Frame Engine",
                    desc: "Computer vision slide extraction for presentation decks and shared visual content",
                    status: "Active",
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] hover:border-amber-500/25 transition-colors"
                  >
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500 dark:text-emerald-400 self-start sm:self-auto">
                      <CheckCircle2 className="h-3 w-3" />
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
