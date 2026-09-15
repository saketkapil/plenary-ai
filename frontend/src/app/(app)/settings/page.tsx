"use client";

import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api, getErrorMessage } from "@/lib/api";
import {
  User,
  Mail,
  Building2,
  Briefcase,
  Layers,
  Globe,
  Calendar,
  LogOut,
  Sliders,
  CheckCircle2,
  Edit3,
  Save,
  X,
  Camera,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BlurFade } from "@/components/ui/blur-fade";
import { motion, AnimatePresence } from "motion/react";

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
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize fields from user & localStorage
  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");

      const savedCompany = localStorage.getItem(`plenary_company_${user.id}`);
      const savedJobTitle = localStorage.getItem(`plenary_jobTitle_${user.id}`);
      const savedDept = localStorage.getItem(`plenary_dept_${user.id}`);
      const savedTimezone = localStorage.getItem(`plenary_timezone_${user.id}`);
      const savedAvatar = localStorage.getItem(`plenary_avatar_${user.id}`);

      if (savedCompany) setCompanyName(savedCompany);
      else setCompanyName("Plenary Executive Systems");

      if (savedJobTitle) setJobTitle(savedJobTitle);
      else setJobTitle("Principal Intelligence Lead");

      if (savedDept) setDepartment(savedDept);
      else setDepartment("Executive Strategy");

      if (savedTimezone) setTimezone(savedTimezone);
      if (savedAvatar) setAvatarUrl(savedAvatar);
    }
  }, [user]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAvatarUrl(dataUrl);
      if (user?.id) {
        localStorage.setItem(`plenary_avatar_${user.id}`, dataUrl);
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    };
    reader.readAsDataURL(file);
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
    <div className="max-w-4xl mx-auto space-y-6 pb-12 pt-2">
      {/* Header */}
      <BlurFade delay={0.02} inView={false}>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-serif text-[var(--text-primary)] tracking-tight">
            Account & Settings
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Manage your personal profile, organization details, and AI pipeline configurations
          </p>
        </div>
      </BlurFade>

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
                className={`relative flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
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
                    className={`h-4 w-4 ${
                      isActive ? "text-amber-600 dark:text-amber-400" : "text-[var(--text-muted)]"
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
            {/* Main Profile & Avatar Card */}
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-7 space-y-6 shadow-sm">
              {/* Profile Photo & Summary Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 pb-6 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  {/* Avatar with Camera Overlay */}
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    title="Click to change profile picture"
                    className="relative group cursor-pointer flex-shrink-0"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt="Profile Avatar"
                        className="h-16 w-16 rounded-2xl object-cover border-2 border-amber-500/40 shadow-lg shadow-red-950/30 group-hover:opacity-90 transition-opacity"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9b2c2c] via-[#b91c1c] to-[#b45309] border border-amber-500/40 text-white font-serif font-bold text-2xl shadow-lg shadow-red-950/40 group-hover:scale-105 transition-transform">
                        {fullName?.charAt(0)?.toUpperCase() || user?.full_name?.charAt(0)?.toUpperCase() || "U"}
                      </div>
                    )}

                    <div className="absolute -bottom-1.5 -right-1.5 p-1.5 rounded-lg bg-[var(--bg-card)] border border-amber-500/50 text-amber-600 dark:text-amber-400 group-hover:scale-110 group-hover:bg-amber-500/10 transition-all shadow-md">
                      <Camera className="h-3.5 w-3.5" />
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarChange}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your Full Name"
                          className="w-full sm:max-w-xs text-lg font-bold font-serif text-[var(--text-primary)] bg-[var(--bg-input)] border border-amber-500/40 rounded-lg px-2.5 py-1 focus:outline-none focus:border-amber-500"
                        />
                        <p className="text-xs text-[var(--text-muted)] italic">
                          Click below to edit organization fields
                        </p>
                      </div>
                    ) : (
                      <>
                        <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">
                          {fullName || user?.full_name || "Plenary User"}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                          {jobTitle} · <span className="text-amber-600 dark:text-amber-400 font-semibold">{companyName}</span>
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-[10px] font-bold font-mono uppercase text-amber-600 dark:text-amber-400">
                            Executive {user?.role || "Member"}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                            <ShieldCheck className="h-3 w-3" />
                            Active Workspace
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Edit Profile / Action Buttons in place of Change Photo */}
                <div className="flex items-center gap-2 self-start sm:self-center">
                  {!isEditing ? (
                    <Button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-300 border border-amber-500/30 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit Profile</span>
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleCancel}
                        disabled={isSaving}
                        className="border-[var(--border-color)] text-[var(--text-secondary)] text-xs cursor-pointer"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleSaveProfile()}
                        disabled={isSaving}
                        size="sm"
                        className="bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-xs gap-1.5 shadow-md shadow-red-950/30 cursor-pointer"
                      >
                        {isSaving ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-200" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <>
                            <Save className="h-3.5 w-3.5" />
                            <span>Save Changes</span>
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* In-Place Editable 6-Tile Grid */}
              <div className="space-y-4 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Profile & Workspace Details
                  </h4>
                  {isEditing && (
                    <span className="text-[11px] font-semibold text-amber-500 animate-pulse">
                      ✎ Editing mode active — edit tiles directly
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Tile 1: Email Address */}
                  <div
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                      isEditing
                        ? "border-amber-500/40 bg-amber-500/[0.03] ring-1 ring-amber-500/20"
                        : "border-[var(--border-color)] bg-[var(--bg-input)]"
                    }`}
                  >
                    <Mail className="h-4 w-4 text-amber-500 flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Email Address</p>
                      {isEditing ? (
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full mt-0.5 bg-transparent border-b border-amber-500/40 focus:border-amber-500 focus:outline-none text-xs font-semibold text-[var(--text-primary)] py-0.5"
                        />
                      ) : (
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                          {email || user?.email || "—"}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tile 2: Company / Organization */}
                  <div
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                      isEditing
                        ? "border-amber-500/40 bg-amber-500/[0.03] ring-1 ring-amber-500/20"
                        : "border-[var(--border-color)] bg-[var(--bg-input)]"
                    }`}
                  >
                    <Building2 className="h-4 w-4 text-amber-500 flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Company / Organization</p>
                      {isEditing ? (
                        <input
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="e.g. Acme Corporation"
                          className="w-full mt-0.5 bg-transparent border-b border-amber-500/40 focus:border-amber-500 focus:outline-none text-xs font-semibold text-[var(--text-primary)] py-0.5"
                        />
                      ) : (
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                          {companyName}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tile 3: Job Title */}
                  <div
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                      isEditing
                        ? "border-amber-500/40 bg-amber-500/[0.03] ring-1 ring-amber-500/20"
                        : "border-[var(--border-color)] bg-[var(--bg-input)]"
                    }`}
                  >
                    <Briefcase className="h-4 w-4 text-amber-500 flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Job Title</p>
                      {isEditing ? (
                        <input
                          type="text"
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          placeholder="e.g. Principal Lead"
                          className="w-full mt-0.5 bg-transparent border-b border-amber-500/40 focus:border-amber-500 focus:outline-none text-xs font-semibold text-[var(--text-primary)] py-0.5"
                        />
                      ) : (
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                          {jobTitle}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tile 4: Department */}
                  <div
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                      isEditing
                        ? "border-amber-500/40 bg-amber-500/[0.03] ring-1 ring-amber-500/20"
                        : "border-[var(--border-color)] bg-[var(--bg-input)]"
                    }`}
                  >
                    <Layers className="h-4 w-4 text-amber-500 flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Department</p>
                      {isEditing ? (
                        <input
                          type="text"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder="e.g. Executive Strategy"
                          className="w-full mt-0.5 bg-transparent border-b border-amber-500/40 focus:border-amber-500 focus:outline-none text-xs font-semibold text-[var(--text-primary)] py-0.5"
                        />
                      ) : (
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                          {department}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tile 5: Timezone & Locale */}
                  <div
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                      isEditing
                        ? "border-amber-500/40 bg-amber-500/[0.03] ring-1 ring-amber-500/20"
                        : "border-[var(--border-color)] bg-[var(--bg-input)]"
                    }`}
                  >
                    <Globe className="h-4 w-4 text-amber-500 flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Timezone & Locale</p>
                      {isEditing ? (
                        <input
                          type="text"
                          value={timezone}
                          onChange={(e) => setTimezone(e.target.value)}
                          className="w-full mt-0.5 bg-transparent border-b border-amber-500/40 focus:border-amber-500 focus:outline-none text-xs font-semibold text-[var(--text-primary)] py-0.5"
                        />
                      ) : (
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                          {timezone}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tile 6: Member Since */}
                  <div className="flex items-start gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]">
                    <Calendar className="h-4 w-4 text-amber-500 flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Member Since</p>
                      <p className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                        {user?.created_at
                          ? new Date(user.created_at).toLocaleDateString("en-US", {
                              month: "long",
                              year: "numeric",
                            })
                          : "September 2026"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sign out section */}
              <div className="pt-5 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Active Session</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Sign out of your Plenary AI workspace on this device</p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={logout}
                  className="gap-2 text-xs cursor-pointer shadow-xs"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </Button>
              </div>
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
