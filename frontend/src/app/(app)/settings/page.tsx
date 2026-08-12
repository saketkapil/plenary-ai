"use client";

import { useAuth } from "@/contexts/AuthContext";
import Image from "next/image";
import { User, Mail, Calendar, Shield, LogOut } from "lucide-react";

export default function SettingsPage() {
  const { user, logout } = useAuth();

  return (
    <div style={{ maxWidth: "600px", margin: "0 auto" }}>
      <div className="animate-fade-up" style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: "1.6rem", color: "var(--text-primary)", margin: "0 0 0.4rem", letterSpacing: "-0.03em" }}>
          Settings
        </h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>
          Manage your account and preferences
        </p>
      </div>

      {/* Profile card */}
      <div className="animate-fade-up delay-100" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(107,70,255,0.12)", borderRadius: "18px", padding: "1.75rem", marginBottom: "1.25rem" }}>
        <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "0.95rem", color: "var(--text-primary)", margin: "0 0 1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <User size={16} color="#A78BFA" /> Profile
        </h2>

        {/* Avatar + name */}
        <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", marginBottom: "1.5rem" }}>
          <div style={{ width: "64px", height: "64px", borderRadius: "50%", background: "linear-gradient(135deg, #6B46FF, #9333EA)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1.5rem", color: "white", flexShrink: 0, boxShadow: "0 4px 20px rgba(107,70,255,0.4)" }}>
            {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div>
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1.1rem", color: "var(--text-primary)", margin: "0 0 0.2rem" }}>{user?.full_name}</p>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", margin: 0 }}>Meeting Intelligence User</p>
          </div>
        </div>

        {/* Info rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {[
            { icon: Mail, label: "Email", value: user?.email },
            { icon: Calendar, label: "Member since", value: user?.created_at ? new Date(user.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "—" },
            { icon: Shield, label: "Account ID", value: user?.id ? `#${user.id}` : "—" },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: "0.875rem", padding: "0.75rem 1rem", background: "rgba(255,255,255,0.03)", borderRadius: "10px" }}>
              <Icon size={15} color="#A78BFA" strokeWidth={1.8} style={{ flexShrink: 0 }} />
              <span style={{ color: "var(--text-muted)", fontSize: "0.82rem", minWidth: "100px" }}>{label}</span>
              <span style={{ color: "var(--text-primary)", fontSize: "0.875rem", fontWeight: 500 }}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* About Planery card */}
      <div className="animate-fade-up delay-200" style={{ background: "rgba(107,70,255,0.05)", border: "1px solid rgba(107,70,255,0.15)", borderRadius: "18px", padding: "1.5rem", marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.875rem" }}>
          <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(107,70,255,0.15)", border: "1px solid rgba(107,70,255,0.25)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Image src="/Logo.png" alt="Planery" width={28} height={28} style={{ objectFit: "contain" }} />
          </div>
          <div>
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "0.95rem", color: "var(--text-primary)", margin: "0 0 0.2rem" }}>Planery AI</p>
            <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", margin: 0 }}>Version 1.0 · Meeting Intelligence Platform</p>
          </div>
        </div>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.82rem", lineHeight: 1.6, margin: "1rem 0 0" }}>
          Transform meeting recordings into transcripts, summaries, action items, and AI-powered insights using multi-agent AI pipeline.
        </p>
      </div>

      {/* Sign out */}
      <div className="animate-fade-up delay-300">
        <button
          onClick={logout}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            width: "100%",
            padding: "0.875rem 1.25rem",
            background: "rgba(248,113,113,0.07)",
            border: "1px solid rgba(248,113,113,0.2)",
            borderRadius: "12px",
            color: "#F87171",
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontWeight: 600,
            fontSize: "0.9rem",
            cursor: "pointer",
            transition: "all 150ms ease",
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(248,113,113,0.12)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(248,113,113,0.07)"; }}
        >
          <LogOut size={16} /> Sign out of Planery
        </button>
      </div>
    </div>
  );
}
