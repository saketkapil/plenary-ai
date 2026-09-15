"use client";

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
  Award,
  Layers,
  TrendingUp,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";

export default function AboutUsPage() {
  const router = useRouter();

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

  const securityStandards = [
    {
      title: "Zero-Data Retention Architecture",
      desc: "Your proprietary discussions and transcripts are never used to train foundation AI models.",
    },
    {
      title: "Tenant-Isolated Encryption",
      desc: "AES-256 encryption at rest and TLS 1.3 in transit with cryptographically separated user workspaces.",
    },
    {
      title: "Role-Based Access Control",
      desc: "Granular workspace authorization ensures sensitive executive sessions remain accessible only to authorized personnel.",
    },
    {
      title: "Immutable Event Auditing",
      desc: "Comprehensive activity logging with time-stamped pipeline telemetry for enterprise compliance.",
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-16 pt-2">
      {/* ── 1. Hero Section ── */}
      <BlurFade delay={0.02} inView={false}>
        <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-950/20 via-[var(--bg-card)] to-[var(--bg-card)] p-8 sm:p-12 backdrop-blur-xl shadow-xl">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-bold tracking-wide">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Executive Intelligence Suite</span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-serif text-[var(--text-primary)] tracking-tight leading-tight">
                Transforming Enterprise Conversations Into Strategic Intelligence
              </h1>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Plenary AI is the operating system for high-stakes meetings. We bridge the gap between spoken discussions and executed strategy by turning unstructured dialogues into verifiable decisions, risk matrices, and accountable commitments.
              </p>
            </div>

            {/* Brand Emblem */}
            <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-[#9b2c2c] via-[#b91c1c] to-[#b45309] border-2 border-amber-400/40 text-amber-200 shadow-2xl shadow-red-950/50 flex-shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-12 h-12 text-amber-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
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
          </div>

          {/* Key Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-10 pt-8 border-t border-[var(--border-subtle)]">
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Processing Speed</p>
              <p className="text-xl font-bold font-serif text-amber-600 dark:text-amber-400">10x Faster</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Instant post-call synthesis</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Attribution Accuracy</p>
              <p className="text-xl font-bold font-serif text-[var(--text-primary)]">99.4%</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Turn-by-turn diarization</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Intelligence Swarm</p>
              <p className="text-xl font-bold font-serif text-emerald-500">5 AI Agents</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Cross-verified analysis</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Data Privacy</p>
              <p className="text-xl font-bold font-serif text-blue-400">Zero Retention</p>
              <p className="text-[11px] text-[var(--text-secondary)]">100% Tenant Isolation</p>
            </div>
          </div>
        </div>
      </BlurFade>

      {/* ── 2. Mission & Purpose ── */}
      <BlurFade delay={0.05} inView={false}>
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 sm:p-10 space-y-6 shadow-sm">
          <div className="max-w-3xl space-y-3">
            <h2 className="text-2xl font-bold font-serif text-[var(--text-primary)]">
              Why Plenary AI?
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
                  className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 space-y-2.5"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="font-bold text-sm text-[var(--text-primary)]">{v.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{v.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </BlurFade>

      {/* ── 3. Core AI Platform Capabilities ── */}
      <BlurFade delay={0.08} inView={false}>
        <div className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold font-serif text-[var(--text-primary)]">
              The Intelligence Platform
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
              Engineered with state-of-the-art multi-agent orchestration and acoustic neural pipelines
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <motion.div
                  key={idx}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-7 space-y-3.5 shadow-sm hover:border-amber-500/35 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-mono">
                        {cap.badge}
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-[var(--text-primary)]">{cap.title}</h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
                      {cap.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </BlurFade>

      {/* ── 4. Enterprise Security, Privacy & Compliance ── */}
      <BlurFade delay={0.11} inView={false}>
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 sm:p-10 space-y-6 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">
                Enterprise Security & Data Governance
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Built to satisfy stringent enterprise privacy and compliance mandates
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {securityStandards.map((sec, i) => (
              <div
                key={i}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                  <h4 className="font-semibold text-xs sm:text-sm text-[var(--text-primary)]">{sec.title}</h4>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed pl-6">
                  {sec.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </BlurFade>

      {/* ── 5. Call To Action Footer ── */}
      <BlurFade delay={0.14} inView={false}>
        <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-red-950/30 via-[var(--bg-card)] to-amber-950/20 p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-md">
          <div className="space-y-1.5 text-center sm:text-left">
            <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">
              Ready to Accelerate Meeting Execution?
            </h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-xl">
              Upload your audio, video, or presentation recordings and experience multi-agent intelligence synthesis.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={() => router.push("/meetings")}
              className="bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-xs py-2.5 px-4 gap-2 shadow-lg shadow-red-950/40 border border-amber-500/35 cursor-pointer"
            >
              <span>Explore Meetings</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </BlurFade>
    </div>
  );
}
