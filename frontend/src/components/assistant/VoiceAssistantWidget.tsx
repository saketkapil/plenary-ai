"use client";

import React, { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import {
  Mic,
  MicOff,
  X,
  Sparkles,
  Loader2,
  RotateCcw,
  ShieldCheck,
  User as UserIcon,
  FileText,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { api, getErrorMessage } from "@/lib/api";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  sources?: Array<{
    meeting_id?: number;
    meeting_title?: string;
    speaker?: string;
    start_time?: number;
    end_time?: number;
    score?: number;
    text?: string;
  }>;
  scope?: string;
  role?: string;
  timestamp: string;
}

export default function VoiceAssistantWidget() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || Boolean(user?.is_admin);

  // Floating window visibility
  const [isOpen, setIsOpen] = useState(false);

  // Assistant states
  const [inputQuery, setInputQuery] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [sttSupported, setSttSupported] = useState(true);

  // Extract active meeting ID if currently on a meeting details page
  const meetingMatch = pathname?.match(/\/meetings\/(\d+)/);
  const activeMeetingId = meetingMatch ? parseInt(meetingMatch[1], 10) : null;

  // Initial welcome greeting
  const getGreeting = () => {
    if (activeMeetingId) {
      return `Hello! I am your Meeting Assistant for Session #${activeMeetingId}. Ask anything about this meeting's discussion, transcript, action items, or key decisions.`;
    }
    if (isAdmin) {
      return "Hello Admin! I am your Executive Platform Assistant. Ask any question about total meetings, registered users, pipeline health, or cross-meeting intelligence.";
    }
    return "Hello! I am your Workspace AI Assistant. Ask questions about your meetings, transcripts, action items, and personal session intelligence.";
  };

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "initial-greeting",
      sender: "ai",
      text: getGreeting(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Context badge label
  const contextLabel = activeMeetingId
    ? `Meeting Grounded (#${activeMeetingId})`
    : isAdmin
    ? "Executive Admin (Platform-Wide DB)"
    : "Workspace (Your Meetings & Data)";

  // Dynamic Suggestion Chips
  const suggestionChips = activeMeetingId
    ? [
        "Summarize this meeting",
        "What are the action items?",
        "What key decisions were made?",
        "Who were the main speakers?",
      ]
    : isAdmin
    ? [
        "How many meetings are there in total?",
        "How many users are registered?",
        "What meetings exist and what is their status?",
        "Recent action items overview",
      ]
    : [
        "How many meetings do I have?",
        "What are my pending action items?",
        "List my recent meetings",
        "Summarize my latest meeting",
      ];

  // Auto scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  // Update greeting when meeting page changes
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "initial-greeting") {
        return [
          {
            id: "initial-greeting",
            sender: "ai",
            text: getGreeting(),
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ];
      }
      return prev;
    });
  }, [activeMeetingId, isAdmin]);

  // Initialize Web Speech API for Speech-to-Text
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (!SpeechRecognition) {
        setSttSupported(false);
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript) {
          setInputQuery(transcript);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition error:", event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, []);

  // Toggle Microphone
  const toggleListening = () => {
    if (!sttSupported) {
      alert("Speech-to-text is not supported in this browser. Please use Chrome, Edge, or Safari.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current?.start();
      } catch (err) {
        console.warn("Recognition already started or error:", err);
      }
    }
  };

  // Submit Query
  const handleSubmit = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const queryText = (customQuery || inputQuery).trim();
    if (!queryText || isLoading) return;

    setInputQuery("");

    // Stop listening if mic was on
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      sender: "user",
      text: queryText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      // Call unified role-based platform assistant endpoint
      const { data } = await api.post("/assistant/chat", {
        question: queryText,
        meeting_id: activeMeetingId || undefined,
      });

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: "ai",
        text: data.answer || "No response received.",
        sources: data.sources || [],
        scope: data.scope,
        role: data.role,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (err) {
      const errorMsg = `Unable to complete request: ${getErrorMessage(err)}`;
      const aiErrorMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: "ai",
        text: errorMsg,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiErrorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = () => {
    setMessages([
      {
        id: "initial-greeting",
        sender: "ai",
        text: getGreeting(),
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
  };

  return (
    <>
      {/* ── Floating Trigger Button (Bottom Right) ─────────────────────────── */}
      <div className="fixed bottom-5 right-5 z-50">
        <motion.button
          id="global-voice-assistant-trigger"
          onClick={() => setIsOpen(!isOpen)}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          title={isOpen ? "Close Voice Assistant" : "Open Voice & In-Context Assistant"}
          className="relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white shadow-xl shadow-amber-950/35 border border-amber-400/30 cursor-pointer transition-all active:scale-95"
        >
          {isOpen ? (
            <X className="h-5 w-5 stroke-[2.5]" />
          ) : (
            <>
              <Mic className="h-5 w-5 text-amber-100" />
              {/* Online indicator dot */}
              <span className="absolute top-0 right-0 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-white dark:border-[#1c1917]" />
              </span>
            </>
          )}
        </motion.button>
      </div>

      {/* ── Floating Voice & In-Context Assistant Panel ─────────────────────── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 14 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-18 right-5 z-50 w-[420px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl shadow-stone-950/30 dark:shadow-black/70 backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--text-primary)]"
          >
            {/* ── Header Section ────────────────────────────────────────────── */}
            <div className="p-3.5 sm:p-4 border-b border-[var(--border-color)] flex items-start justify-between gap-3 bg-[var(--bg-modal)]/60">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/20 to-red-900/30 border border-amber-500/30 text-amber-600 dark:text-amber-400 shadow-sm">
                  {activeMeetingId ? (
                    <FileText className="h-4.5 w-4.5" />
                  ) : isAdmin ? (
                    <ShieldCheck className="h-4.5 w-4.5 text-amber-400" />
                  ) : (
                    <UserIcon className="h-4.5 w-4.5 text-amber-400" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[var(--text-primary)] tracking-tight leading-none">
                    Voice & In-Context Assistant
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1 font-medium truncate max-w-[220px]">
                    {contextLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={handleClearHistory}
                  title="Reset conversation"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Close Assistant"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* ── Badges / STT Status Bar (Harmonized Theme) ────────────────── */}
            <div className="px-3.5 sm:px-4 py-2 flex items-center justify-between gap-2 border-b border-[var(--border-color)]/60 bg-[var(--bg-card)]">
              {/* STT Status Pill */}
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all ${
                  isListening
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/40 animate-pulse"
                    : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isListening ? "bg-rose-500 animate-ping" : "bg-emerald-500"
                  }`}
                />
                <span>{isListening ? "Listening..." : "Voice STT Active"}</span>
              </div>

              <span className="text-[10px] text-[var(--text-muted)] font-mono">
                {isAdmin ? "Admin DB Access" : "Personal Workspace"}
              </span>
            </div>

            {/* ── Conversation History Area ─────────────────────────────────── */}
            <div className="flex-1 max-h-[280px] overflow-y-auto p-3.5 sm:p-4 space-y-3 scrollbar-thin">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      msg.sender === "user"
                        ? "bg-gradient-to-r from-[#9b2c2c] to-[#b45309] text-white shadow-md shadow-amber-950/20 rounded-tr-xs"
                        : "bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-tl-xs shadow-xs"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {/* Grounded Source Citations */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-1.5 border-t border-amber-500/20 text-[10px] text-amber-600 dark:text-amber-400 font-medium space-y-1">
                        <div className="font-semibold">References & Transcripts:</div>
                        <div className="flex flex-wrap gap-1">
                          {msg.sources.map((s, idx) => {
                            const m = s.start_time !== undefined ? Math.floor(s.start_time / 60) : 0;
                            const sec = s.start_time !== undefined ? Math.floor(s.start_time % 60) : 0;
                            return (
                              <span
                                key={idx}
                                title={s.text}
                                className="font-mono px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/20 rounded text-[9px]"
                              >
                                {s.meeting_title ? `${s.meeting_title}: ` : ""}
                                [{m}:{sec.toString().padStart(2, "0")}]
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="text-[9px] text-[var(--text-muted)] mt-0.5 px-1">{msg.timestamp}</span>
                </div>
              ))}

              {isLoading && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
                  <span>Querying database & analyzing context...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ── Quick Suggestion Chips ────────────────────────────────────── */}
            {messages.length <= 2 && (
              <div className="px-3.5 py-1.5 flex flex-wrap gap-1 border-t border-[var(--border-color)]/50 bg-[var(--bg-card)]">
                {suggestionChips.map((chip, i) => (
                  <button
                    key={i}
                    onClick={() => handleSubmit(undefined, chip)}
                    className="text-[10px] px-2 py-0.5 rounded-full border border-amber-500/20 bg-amber-500/5 hover:bg-amber-500/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer truncate max-w-[200px]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* ── Input Bar (Sleek, Compact & Theme Harmonized) ─────────────── */}
            <form
              onSubmit={(e) => handleSubmit(e)}
              className="p-2.5 sm:p-3 border-t border-[var(--border-color)] bg-[var(--bg-modal)]/70 flex items-center gap-2"
            >
              {/* Dedicated Compact Microphone Button */}
              <button
                type="button"
                onClick={toggleListening}
                title={isListening ? "Stop listening" : "Click to speak"}
                className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                  isListening
                    ? "bg-rose-500/15 border-rose-500 text-rose-500 shadow-md shadow-rose-500/20 animate-pulse"
                    : "bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-amber-500 hover:border-amber-500/50 hover:bg-amber-500/10"
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

              {/* Text Input Field */}
              <input
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder={isListening ? "Listening... speak now" : "Ask or click mic to speak..."}
                className="flex-1 h-9 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 transition-all shadow-inner"
              />

              {/* ✨ Ask Button */}
              <button
                type="submit"
                disabled={!inputQuery.trim() || isLoading}
                className="flex h-9 px-3.5 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#881337] hover:to-[#92400e] text-white font-semibold text-xs shadow-md shadow-amber-950/25 disabled:opacity-50 cursor-pointer active:scale-95 transition-all flex-shrink-0"
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-200" />
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-amber-200" />
                    <span>Ask</span>
                  </>
                )}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
