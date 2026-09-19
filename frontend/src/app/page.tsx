"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Shield,
  BrainCircuit,
  FileAudio,
  Image as ImageIcon,
  Zap,
  CheckCircle2,
  Users,
  Target,
  Lock,
  ArrowRight,
  Layers,
  TrendingUp,
  Sun,
  Moon,
  LogIn,
  Check,
  Scale,
  ListTodo,
  ShieldAlert,
  Clock,
  Cpu,
  ChevronRight,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { motion, AnimatePresence } from "motion/react";

export default function LandingPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const [activeDemoTab, setActiveDemoTab] = useState<"summary" | "actions" | "decisions" | "risks">("summary");

  const capabilities = [
    {
      icon: BrainCircuit,
      title: "Autonomous Intelligence Swarm",
      desc: "A cooperative multi-agent architecture where specialized supervisor, summarizer, decision, and risk agents independently analyze and cross-verify meeting dialogues to eliminate hallucinations and deliver verified executive clarity.",
      badge: "Multi-Agent System",
    },
    {
      icon: FileAudio,
      title: "Neural Diarization & Attribution",
      desc: "Advanced neural speech-to-text combined with acoustic speaker clustering guarantees turn-by-turn participant attribution, separating simultaneous speakers and preserving dialogue cadence with surgical precision.",
      badge: "Acoustic Intelligence",
    },
    {
      icon: ImageIcon,
      title: "Visual Presentation OCR",
      desc: "Integrated computer vision frame analyzers extract slide decks, spreadsheets, architectural diagrams, and financial metrics shared during video conferences, fusing visual context directly with spoken decisions.",
      badge: "Computer Vision",
    },
    {
      icon: Zap,
      title: "Cross-Meeting Knowledge Graph & RAG",
      desc: "High-dimensional vector embeddings turn organizational meetings into a unified, queryable knowledge base. Retrieve historical decisions, verify past commitments, and ask complex questions with verified citations.",
      badge: "Semantic Graph",
    },
  ];

  const values = [
    {
      icon: Target,
      title: "Signal Over Noise",
      desc: "We believe leaders shouldn't have to re-listen to 60-minute recordings. Plenary AI extracts the pivotal 5% that drives 95% of execution.",
    },
    {
      icon: Layers,
      title: "Permanent Institutional Memory",
      desc: "Decisions and strategic rationales shouldn't disappear when a call ends. We preserve context, tradeoffs, and milestones across teams.",
    },
    {
      icon: TrendingUp,
      title: "Accelerated Decision Velocity",
      desc: "From automatic action item tracking to friction-point detection, we eliminate the lag between strategy alignment and task delivery.",
    },
  ];

  const pipelineStages = [
    {
      step: "01",
      title: "Intelligent Ingestion",
      desc: "Audio, video, or presentation decks (MP3, WAV, MP4, M4A, PDF) are encrypted, preprocessed, and streamed to accelerated GPU workers.",
      icon: Cpu,
    },
    {
      step: "02",
      title: "Neural ASR & Diarization",
      desc: "Whisper speech-to-text and acoustic speaker diarization decode speech and attribute dialogue turns to distinct participants.",
      icon: FileAudio,
    },
    {
      step: "03",
      title: "Multi-Agent Swarm Synthesis",
      desc: "Specialized agents analyze topics, verify decisions, detect blockers, extract tasks with owners, and compute vector embeddings.",
      icon: BrainCircuit,
    },
    {
      step: "04",
      title: "Executive Deliverables",
      desc: "The 5-block executive synthesis, interactive transcripts, milestone timeline, and semantic Q&A knowledge base go live instantly.",
      icon: Sparkles,
    },
  ];

  const securityStandards = [
    {
      title: "Zero-Data Retention Architecture",
      desc: "Your proprietary discussions, recordings, and transcripts are never used to train foundation AI models.",
    },
    {
      title: "Tenant-Isolated Encryption",
      desc: "AES-256 encryption at rest and TLS 1.3 in transit with cryptographically separated workspace partitions.",
    },
    {
      title: "Role-Based Access Control",
      desc: "Granular workspace authorization ensures sensitive executive sessions remain accessible only to authorized personnel.",
    },
    {
      title: "Immutable Event Auditing",
      desc: "Comprehensive activity logging with time-stamped pipeline telemetry for complete enterprise compliance.",
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] relative overflow-x-hidden selection:bg-amber-500/20 selection:text-amber-400">
      {/* ── Ambient Background Lighting (Luxury Wine & Amber Aura) ── */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-[20%] -left-[10%] h-[600px] w-[600px] rounded-full bg-amber-600/[0.08] dark:bg-amber-700/[0.05] blur-[120px]" />
        <div className="absolute top-[30%] -right-[10%] h-[650px] w-[650px] rounded-full bg-red-800/[0.07] dark:bg-red-950/[0.12] blur-[140px]" />
        <div className="absolute bottom-[5%] left-[25%] h-[550px] w-[550px] rounded-full bg-[#9b2c2c]/[0.05] dark:bg-[#7f1d1d]/[0.08] blur-[110px]" />
      </div>

      {/* ── TOP NAVIGATION BAR ── */}
      <header className="sticky top-0 z-50 w-full border-b border-[var(--border-color)] bg-[var(--bg-app)]/85 backdrop-blur-2xl transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo & Name */}
          <Link href="/" className="flex items-center gap-3 group cursor-pointer">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9b2c2c] via-[#b91c1c] to-[#b45309] border border-amber-400/40 text-amber-200 shadow-md shadow-red-950/30 group-hover:scale-105 transition-transform">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]"
              >
                <path
                  d="M4 10V14M8 6V18M12 3V21M16 7V17M20 11V13"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="18" cy="5" r="2" fill="#fef3c7" />
              </svg>
            </div>
            <div>
              <span className="font-serif font-extrabold text-base sm:text-lg tracking-tight text-[var(--text-primary)]">
                PLENARY<span className="text-amber-600 dark:text-amber-400">.AI</span>
              </span>
              <span className="hidden sm:block text-[9px] font-mono tracking-widest text-[var(--text-muted)] uppercase -mt-1">
                Executive Operating System
              </span>
            </div>
          </Link>

          {/* Center Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[var(--text-secondary)]">
            <a href="#platform" className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
              Platform
            </a>
            <a href="#showcase" className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
              Workspace Preview
            </a>
            <a href="#architecture" className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
              Pipeline
            </a>
            <a href="#security" className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
              Security
            </a>
            <a href="#mission" className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
              About
            </a>
          </nav>

          {/* Right Action Controls: Mode Switch & Sign In */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Theme Toggle Button */}
            <button
              id="landing-theme-toggle"
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] hover:border-amber-500/35 hover:bg-amber-500/10 text-amber-500 dark:text-amber-400 transition-all cursor-pointer"
              aria-label="Toggle color theme"
            >
              <AnimatePresence mode="wait" initial={false}>
                {theme === "dark" ? (
                  <motion.div
                    key="sun"
                    initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Sun className="h-4 w-4 text-amber-400" />
                  </motion.div>
                ) : (
                  <motion.div
                    key="moon"
                    initial={{ rotate: 90, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: -90, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Moon className="h-4 w-4 text-amber-700" />
                  </motion.div>
                )}
              </AnimatePresence>
            </button>

            {/* Primary Sign In Button on Top Bar */}
            {isAuthenticated ? (
              <Button
                id="landing-topbar-workspace"
                onClick={() => router.push("/dashboard")}
                className="bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold text-xs py-2 px-3.5 sm:px-4 rounded-xl shadow-md shadow-red-950/30 gap-1.5 cursor-pointer border border-amber-500/30"
              >
                <span>Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  id="landing-topbar-signin"
                  onClick={() => router.push("/login")}
                  variant="outline"
                  className="border-[var(--border-color)] bg-[var(--bg-input)] hover:bg-amber-500/10 hover:border-amber-500/40 text-[var(--text-primary)] hover:text-amber-600 dark:hover:text-amber-400 font-semibold text-xs py-2 px-3.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <LogIn className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Sign In</span>
                </Button>

                <Button
                  id="landing-topbar-register"
                  onClick={() => router.push("/register")}
                  className="hidden sm:inline-flex bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold text-xs py-2 px-3.5 rounded-xl shadow-md shadow-red-950/30 gap-1.5 cursor-pointer border border-amber-500/30"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT ── */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20 sm:space-y-28 py-10 sm:py-16">
        {/* ── 1. HERO SECTION ── */}
        <section className="text-center space-y-8 max-w-4xl mx-auto pt-4 sm:pt-8">
          <BlurFade delay={0.04} inView={false}>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-bold tracking-wide shadow-xs mb-3">
              <Sparkles className="h-3.5 w-3.5 animate-pulse" />
              <span>Autonomous Multi-Agent Meeting Operating System</span>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold font-serif text-[var(--text-primary)] tracking-tight leading-[1.12]">
              Transforming Enterprise Conversations Into{" "}
              <span className="bg-gradient-to-r from-[#9b2c2c] via-[#d97706] to-[#f59e0b] bg-clip-text text-transparent">
                Strategic Intelligence
              </span>
            </h1>
          </BlurFade>

          <BlurFade delay={0.08} inView={false}>
            <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl mx-auto">
              Plenary AI bridges the gap between spoken discussions and executed strategy. We turn unstructured dialogues into verifiable decisions, risk matrices, and accountable commitments with turn-by-turn speaker attribution.
            </p>
          </BlurFade>

          {/* Hero CTAs */}
          <BlurFade delay={0.12} inView={false}>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
              <Button
                id="hero-signin-cta"
                onClick={() => router.push("/login")}
                size="lg"
                className="w-full sm:w-auto bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-bold text-sm py-3.5 px-7 rounded-2xl shadow-xl shadow-red-950/40 gap-2 cursor-pointer border border-amber-500/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Sign In to Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <a
                href="#showcase"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-amber-500/5 hover:border-amber-500/35 px-6 py-3 text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
              >
                <span>Explore Interactive Showcase</span>
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </BlurFade>

          {/* Key Metrics Strip */}
          <BlurFade delay={0.16} inView={false}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-8 max-w-4xl mx-auto">
              {[
                { title: "Processing Speed", value: "10x Faster", desc: "Instant post-call synthesis", color: "text-amber-600 dark:text-amber-400" },
                { title: "Attribution Accuracy", value: "99.4%", desc: "Turn-by-turn diarization", color: "text-[var(--text-primary)]" },
                { title: "Intelligence Swarm", value: "5 AI Agents", desc: "Cross-verified analysis", color: "text-emerald-500" },
                { title: "Data Governance", value: "Zero Retention", desc: "100% Tenant isolation", color: "text-blue-400" },
              ].map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 text-left space-y-1 shadow-xs backdrop-blur-md hover:border-amber-500/25 transition-all"
                >
                  <p className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">{m.title}</p>
                  <p className={`text-xl sm:text-2xl font-bold font-serif ${m.color}`}>{m.value}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{m.desc}</p>
                </div>
              ))}
            </div>
          </BlurFade>
        </section>

        {/* ── 2. WORKSPACE SHOWCASE & THE 5 BLOCKS ── */}
        <section id="showcase" className="space-y-6">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
              <Sparkles className="h-3 w-3" /> Live Artifact Demo
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)]">
              Decision-Ready Executive Intelligence
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              How the multi-agent system transforms dense conversations into 5 structured, segregated blocks
            </p>
          </div>

          {/* Interactive Workspace Mockup Card */}
          <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-b from-[var(--bg-card)] to-[var(--bg-card)] overflow-hidden shadow-2xl backdrop-blur-xl">
            {/* Top Workspace Header Bar */}
            <div className="p-4 sm:p-5 border-b border-[var(--border-color)] bg-[var(--bg-input)]/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-serif font-bold text-sm sm:text-base text-[var(--text-primary)]">
                  Q3 Executive Financial & Operations Alignment
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                  Completed
                </span>
                <span className="text-xs text-[var(--text-muted)] font-mono hidden sm:inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" /> 27:09 min
                </span>
              </div>

              {/* Mock Workspace Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
                {[
                  { id: "summary", label: "Summary (5 Blocks)", icon: Sparkles },
                  { id: "actions", label: "Actions (7)", icon: ListTodo },
                  { id: "decisions", label: "Decisions (6)", icon: Scale },
                  { id: "risks", label: "Risks (3)", icon: ShieldAlert },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveDemoTab(t.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                      activeDemoTab === t.id
                        ? "bg-gradient-to-r from-[#9b2c2c] to-[#b45309] text-white shadow-sm font-bold"
                        : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <t.icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Tab Preview Container */}
            <div className="p-5 sm:p-8 space-y-4">
              {activeDemoTab === "summary" && (
                <div className="space-y-4">
                  {/* Block 1: Executive Overview */}
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                      <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)] flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-amber-500" /> Executive Overview
                      </h4>
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                        Executive Synthesis
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                        <span>The team conducted a deep-dive review of the financial operations dashboard to finalize standardized metrics and presentation logic.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                        <span>Clarified exact definitions for revenue versus backlog buckets, expense allocation tiles, and time-period labeling conventions.</span>
                      </li>
                    </ul>
                  </div>

                  {/* Block 2: Key Discussion Topics */}
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                      <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)] flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-amber-500" /> Key Discussion Topics
                      </h4>
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                        Executive Synthesis
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                        <span><strong>Decimal Precision:</strong> All financial values in millions must show two decimal places ($12.34M) for executive reporting consistency.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                        <span><strong>Aging Buckets:</strong> Standardized legend color standards (Blue for ≤90 days, Red for &gt;90 days) aligning with EMEA operational standards.</span>
                      </li>
                    </ul>
                  </div>

                  {/* Block 3: Key Decisions & Consensus */}
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.03] dark:bg-amber-950/[0.08] p-5 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
                      <h4 className="font-bold text-sm sm:text-base text-amber-600 dark:text-amber-400 flex items-center gap-2">
                        <Scale className="h-4 w-4" /> Key Decisions & Consensus
                      </h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                        Decisions & Consensus
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                        <span>Adopt two-decimal formatting for million-scale figures across all operational dashboards (Speaker 1).</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                        <span>Treat backlog strictly as future pending orders; past orders convert directly to revenue (Speaker 1, Speaker 2).</span>
                      </li>
                    </ul>
                  </div>

                  {/* Block 4: Risks & Blockers */}
                  <div className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.03] dark:bg-rose-950/[0.1] p-5 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-rose-500/20 pb-2">
                      <h4 className="font-bold text-sm sm:text-base text-rose-600 dark:text-rose-400 flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4" /> Risks & Blockers
                      </h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                        Risks & Blockers
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 mt-2 flex-shrink-0" />
                        <span>Inaccurate backlog and sales figures due to inconsistent month-by-month calculation definitions across regional branches.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 mt-2 flex-shrink-0" />
                        <span>Absence of explicit year indicator labels on monthly views risks incorrect comparative baseline analysis.</span>
                      </li>
                    </ul>
                  </div>

                  {/* Block 5: Immediate Next Steps */}
                  <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.03] dark:bg-emerald-950/[0.1] p-5 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                      <h4 className="font-bold text-sm sm:text-base text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                        <ListTodo className="h-4 w-4" /> Immediate Next Steps
                      </h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Next Steps & Actions
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                        <span>Dashboard team to apply two-decimal format and update chart legends (Owner: Dashboard Engineer).</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
                        <span>Validate all totals and backlog calculations against source ERP database (Owner: Data Analyst).</span>
                      </li>
                    </ul>
                  </div>
                </div>
              )}

              {activeDemoTab === "actions" && (
                <div className="space-y-2.5">
                  {[
                    { task: "Dashboard team to apply two-decimal format and update legends", owner: "Dashboard Engineer", status: "open" },
                    { task: "Redesign expense tile per specifications", owner: "UI/UX Designer", status: "open" },
                    { task: "Add top/bottom N toggle and region filter controls", owner: "Front-end Developer", status: "open" },
                    { task: "Validate all totals and backlog calculations against source data", owner: "Data Analyst", status: "open" },
                    { task: "Schedule review meeting on Monday to confirm changes", owner: "Project Lead", status: "done" },
                  ].map((a, i) => (
                    <div key={i} className="flex items-center justify-between p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]/40 text-xs sm:text-sm">
                      <div className="flex items-center gap-3">
                        <span className={`h-4 w-4 rounded-md flex items-center justify-center border ${a.status === 'done' ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-500'}`}>
                          {a.status === 'done' && <Check className="h-3 w-3" />}
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">{a.task}</span>
                      </div>
                      <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                        {a.owner}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeDemoTab === "decisions" && (
                <div className="space-y-2.5">
                  {[
                    { decision: "Adopt two-decimal formatting for million-scale figures across all financial charts", speaker: "Speaker 1" },
                    { decision: "Standardize aging bucket legend color rules (Blue for ≤90 days, Red for >90 days)", speaker: "Speaker 1" },
                    { decision: "Treat backlog strictly as future pending orders; past-due amounts convert to revenue", speaker: "Speaker 1, Speaker 2" },
                    { decision: "Remove transaction count and raw quantity metrics from executive tile views", speaker: "Speaker 1" },
                  ].map((d, i) => (
                    <div key={i} className="p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/[0.02] space-y-1 text-xs sm:text-sm">
                      <p className="font-medium text-[var(--text-primary)] leading-relaxed">{d.decision}</p>
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 font-mono">Consensus Sponsor: {d.speaker}</p>
                    </div>
                  ))}
                </div>
              )}

              {activeDemoTab === "risks" && (
                <div className="space-y-2.5">
                  {[
                    { risk: "Inaccurate backlog and sales figures due to incorrect decimal formatting and legend definitions", severity: "Medium" },
                    { risk: "Potential misclassification of backlog if definitions are not uniformly applied across branches", severity: "High" },
                    { risk: "Absence of year information may cause month-level comparative data to be misread", severity: "Low" },
                  ].map((r, i) => (
                    <div key={i} className="flex items-center justify-between p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.03] text-xs sm:text-sm">
                      <span className="font-medium text-[var(--text-primary)]">{r.risk}</span>
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                        r.severity === 'High' ? 'bg-rose-500/15 border-rose-500/30 text-rose-400' : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                      }`}>
                        {r.severity} Severity
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── 3. PLATFORM CAPABILITIES ── */}
        <section id="platform" className="space-y-8">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)]">
              The Intelligence Platform
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Engineered with state-of-the-art multi-agent orchestration, acoustic neural pipelines, and semantic vector graphs
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <motion.div
                  key={idx}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-7 space-y-4 shadow-sm hover:border-amber-500/35 transition-all flex flex-col justify-between backdrop-blur-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-mono">
                        {cap.badge}
                      </span>
                    </div>
                    <h3 className="font-bold text-lg text-[var(--text-primary)] font-serif">{cap.title}</h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
                      {cap.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* ── 4. PIPELINE ARCHITECTURE (HOW IT WORKS) ── */}
        <section id="architecture" className="space-y-8">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)]">
              Autonomous Pipeline Architecture
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              From raw audio upload to multi-agent intelligence synthesis without manual intervention
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {pipelineStages.map((st, i) => {
              const Icon = st.icon;
              return (
                <div
                  key={i}
                  className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-3 shadow-xs relative overflow-hidden group hover:border-amber-500/30 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-2xl font-bold text-amber-600/30 dark:text-amber-400/20">
                      {st.step}
                    </span>
                    <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">{st.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{st.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 5. MISSION & VALUES (WHY PLENARY AI?) ── */}
        <section id="mission" className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 sm:p-12 space-y-8 shadow-sm">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold">
              Our Core Philosophy
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)]">
              Why Modern Enterprises Rely on Plenary AI
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Modern enterprises spend millions of hours in strategy reviews, board discussions, sprint syncs, and client consultations. Yet, the vast majority of insights, decisions, and unassigned commitments vanish the moment the call ends.
            </p>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Plenary AI replaces passive recording tools with an active intelligence engine. We don&apos;t just transcribe words; we extract consensus resolutions, detect strategic blockers, map timelines, and automatically catalog deliverables for immediate execution.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-subtle)]">
            {values.map((v, i) => {
              const Icon = v.icon;
              return (
                <div
                  key={i}
                  className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 space-y-2.5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">{v.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{v.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 6. ENTERPRISE SECURITY & DATA GOVERNANCE ── */}
        <section id="security" className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 sm:p-12 space-y-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex-shrink-0">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold font-serif text-[var(--text-primary)]">
                Enterprise Security & Data Governance
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Built to satisfy stringent enterprise privacy, encryption, and zero-retention mandates
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {securityStandards.map((sec, i) => (
              <div
                key={i}
                className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                  <h4 className="font-semibold text-xs sm:text-sm text-[var(--text-primary)]">{sec.title}</h4>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed pl-6">
                  {sec.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── 7. FINAL CALL TO ACTION (CTA) ── */}
        <section className="relative overflow-hidden rounded-3xl border border-amber-500/40 bg-gradient-to-r from-red-950/40 via-[var(--bg-card)] to-amber-950/30 p-8 sm:p-14 text-center space-y-6 shadow-2xl">
          <div className="space-y-3 max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold font-serif text-[var(--text-primary)]">
              Ready to Accelerate Meeting Execution?
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Sign in to your Plenary AI workspace to upload recordings, run automated intelligence, and search historical decisions across all sessions.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              id="cta-bottom-signin"
              onClick={() => router.push("/login")}
              size="lg"
              className="w-full sm:w-auto bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-bold text-sm py-3 px-8 rounded-2xl shadow-xl shadow-red-950/40 gap-2 cursor-pointer border border-amber-500/40"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In to Account</span>
            </Button>
            <Button
              id="cta-bottom-register"
              onClick={() => router.push("/register")}
              variant="outline"
              size="lg"
              className="w-full sm:w-auto border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-amber-500/10 text-[var(--text-primary)] font-semibold text-sm py-3 px-7 rounded-2xl"
            >
              <span>Create Free Account</span>
            </Button>
          </div>
        </section>
      </main>

      {/* ── FOOTER ── */}
      <footer className="border-t border-[var(--border-color)] bg-[var(--bg-app)] py-10 mt-16 text-xs text-[var(--text-muted)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-6 w-6 rounded-lg bg-gradient-to-br from-[#9b2c2c] to-[#b45309] flex items-center justify-center text-amber-200">
              <Sparkles className="h-3 w-3" />
            </div>
            <span className="font-serif font-bold text-sm text-[var(--text-primary)]">
              Plenary AI
            </span>
            <span className="text-[10px] text-[var(--text-muted)]">
              © {new Date().getFullYear()} Plenary Executive Systems Inc. All rights reserved.
            </span>
          </div>

          <div className="flex items-center gap-6">
            <a href="#platform" className="hover:text-[var(--text-primary)] transition-colors">Platform</a>
            <a href="#security" className="hover:text-[var(--text-primary)] transition-colors">Security</a>
            <Link href="/login" className="hover:text-amber-500 transition-colors font-semibold">Sign In</Link>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] text-emerald-400 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>All Systems Operational</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

