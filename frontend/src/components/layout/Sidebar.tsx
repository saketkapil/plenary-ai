"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { api, getErrorMessage } from "@/lib/api";
import { Meeting } from "@/types";
import {
  LayoutDashboard,
  Video,
  Search,
  Settings,
  LogOut,
  ChevronRight,
  Plus,
  User,
  X,
  Loader2,
  Upload,
  Wrench,
} from "lucide-react";

// ── Modal Component for Sidebar Create Meeting ─────────────────────────────────
function SidebarCreateMeetingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (meeting: Meeting) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    setError("");
    setIsLoading(true);
    try {
      const { data } = await api.post<Meeting>("/meetings", {
        title: title.trim(),
        description: description.trim() || undefined,
      });
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 200,
        padding: "1rem",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="animate-fade-up"
        style={{
          background: "rgba(20, 14, 40, 0.98)",
          border: "1px solid rgba(107,70,255,0.25)",
          borderRadius: "20px",
          padding: "2rem",
          width: "100%",
          maxWidth: "440px",
          boxShadow: "0 20px 80px rgba(0,0,0,0.6), 0 0 60px rgba(107,70,255,0.15)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem" }}>
          <div>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: "1.15rem", color: "var(--text-primary)", margin: 0 }}>
              Create Meeting
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", margin: "0.25rem 0 0" }}>
              Create a new meeting room or recording session
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "none",
              borderRadius: "8px",
              width: "32px",
              height: "32px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-muted)",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div style={{ background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.25)", borderRadius: "10px", padding: "0.65rem 1rem", color: "#FCA5A5", fontSize: "0.82rem", marginBottom: "1rem" }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
          <div>
            <label style={{ color: "var(--text-secondary)", fontSize: "0.8rem", fontWeight: 500, marginBottom: "0.4rem", display: "block" }}>
              Meeting title *
            </label>
            <input
              id="sidebar-create-meeting-title"
              type="text"
              placeholder="e.g. Weekly Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
              style={{
                width: "100%",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(107,70,255,0.2)",
                borderRadius: "10px",
                padding: "0.75rem 1rem",
                color: "var(--text-primary)",
                fontSize: "0.9rem",
                outline: "none",
              }}
            />
          </div>

          <div>
            <label style={{ color: "var(--text-secondary)", fontSize: "0.8rem", fontWeight: 500, marginBottom: "0.4rem", display: "block" }}>
              Description (optional)
            </label>
            <textarea
              id="sidebar-create-meeting-desc"
              placeholder="Brief summary or agenda…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              style={{
                width: "100%",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(107,70,255,0.2)",
                borderRadius: "10px",
                padding: "0.75rem 1rem",
                color: "var(--text-primary)",
                fontSize: "0.9rem",
                outline: "none",
                resize: "vertical",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.25rem" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: "0.75rem",
                borderRadius: "10px",
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "var(--text-secondary)",
                fontWeight: 500,
                cursor: "pointer",
                fontSize: "0.9rem",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              style={{
                flex: 2,
                padding: "0.75rem",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #6B46FF, #9333EA)",
                border: "none",
                color: "white",
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 600,
                cursor: isLoading ? "not-allowed" : "pointer",
                fontSize: "0.9rem",
                opacity: isLoading ? 0.7 : 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
              }}
            >
              {isLoading ? <Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> : <Plus size={15} />}
              {isLoading ? "Creating…" : "Create Meeting"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const [showCreateModal, setShowCreateModal] = useState(false);

  const handleCreated = (meeting: Meeting) => {
    queryClient.invalidateQueries({ queryKey: ["meetings"] });
    setShowCreateModal(false);
    router.push(`/meetings/${meeting.id}`);
  };

  return (
    <>
      <aside
        style={{
          width: "240px",
          minHeight: "100vh",
          background: "var(--bg-sidebar)",
          borderRight: "1px solid var(--border-color)",
          display: "flex",
          flexDirection: "column",
          padding: "0",
          position: "fixed",
          left: 0,
          top: 0,
          bottom: 0,
          backdropFilter: "blur(20px)",
          zIndex: 50,
          transition: "background 250ms ease, border-color 250ms ease",
        }}
      >
        {/* ── Logo Header ─────────────────────────────────────────────── */}
        <div
          style={{
            padding: "1.25rem 1.25rem 1rem",
            borderBottom: "1px solid rgba(107, 70, 255, 0.08)",
          }}
        >
          <Link href="/dashboard" style={{ display: "flex", alignItems: "center", gap: "0.75rem", textDecoration: "none" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                background: "rgba(107,70,255,0.18)",
                border: "1px solid rgba(107,70,255,0.3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                boxShadow: "0 4px 12px rgba(107,70,255,0.2)",
              }}
            >
              <Image src="/Logo.png" alt="Planery" width={30} height={30} style={{ objectFit: "contain" }} />
            </div>
            <span
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 700,
                fontSize: "1.15rem",
                background: "linear-gradient(135deg, #A78BFA, #C4B5FD)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                letterSpacing: "-0.02em",
              }}
            >
              Plenary
            </span>
          </Link>
        </div>

        {/* ── Navigation List ──────────────────────────────────────────── */}
        <nav style={{ flex: 1, padding: "1rem 0.75rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
          {/* Dashboard Item */}
          <Link
            href="/dashboard"
            className={`nav-item ${pathname === "/dashboard" ? "active" : ""}`}
          >
            <LayoutDashboard size={17} strokeWidth={pathname === "/dashboard" ? 2.2 : 1.8} />
            <span style={{ flex: 1 }}>Dashboard</span>
            {pathname === "/dashboard" && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
          </Link>

          {/* 5b. Create Meeting purple pill button JUST BEFORE Meetings */}
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.5rem",
              padding: "0.65rem 1rem",
              margin: "0.35rem 0",
              background: "linear-gradient(135deg, #6B46FF 0%, #9333EA 100%)",
              border: "none",
              borderRadius: "12px",
              color: "white",
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 600,
              fontSize: "0.85rem",
              cursor: "pointer",
              boxShadow: "0 4px 16px rgba(107,70,255,0.35)",
              transition: "all 200ms ease",
              width: "100%",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-1px)";
              (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 6px 20px rgba(107,70,255,0.5)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.transform = "";
              (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 4px 16px rgba(107,70,255,0.35)";
            }}
          >
            <Plus size={16} />
            <span>Create meeting</span>
          </button>

          {/* Meetings Item */}
          <Link
            href="/meetings"
            className={`nav-item ${pathname === "/meetings" ? "active" : ""}`}
          >
            <Video size={17} strokeWidth={pathname === "/meetings" ? 2.2 : 1.8} />
            <span style={{ flex: 1 }}>Meetings</span>
            {pathname === "/meetings" && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
          </Link>

          {/* Upload Meeting Item */}
          <button
            onClick={() => setShowCreateModal(true)}
            className="nav-item"
            style={{ width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer" }}
          >
            <Upload size={17} />
            <span style={{ flex: 1 }}>Upload Meeting</span>
          </button>

          {/* Search Item */}
          <Link
            href="/search"
            className={`nav-item ${pathname === "/search" ? "active" : ""}`}
          >
            <Search size={17} strokeWidth={pathname === "/search" ? 2.2 : 1.8} />
            <span style={{ flex: 1 }}>Search</span>
            {pathname === "/search" && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
          </Link>

          {/* Admin Item (shown for admins only) */}
          {(user?.role === "admin" || user?.is_admin) && (
            <Link
              href="/admin"
              className={`nav-item ${pathname === "/admin" ? "active" : ""}`}
            >
              <Wrench size={17} strokeWidth={pathname === "/admin" ? 2.2 : 1.8} />
              <span style={{ flex: 1 }}>Admin</span>
              {pathname === "/admin" && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
            </Link>
          )}

          {/* Divider */}
          <div style={{ height: "1px", background: "rgba(107, 70, 255, 0.1)", margin: "0.5rem 0.25rem" }} />

          {/* 5d. Profile section relocated below Search, above Settings */}
          <div
            style={{
              padding: "0.6rem 0.75rem",
              borderRadius: "12px",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(107,70,255,0.12)",
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              marginBottom: "0.25rem",
            }}
          >
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, #6B46FF, #9333EA)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 700,
                fontSize: "0.8rem",
                color: "white",
              }}
            >
              {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ color: "var(--text-primary)", fontSize: "0.8rem", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", margin: 0 }}>
                {user?.full_name || "User"}
              </p>
              <p style={{ color: "var(--text-muted)", fontSize: "0.7rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", margin: 0 }}>
                {user?.email}
              </p>
            </div>
          </div>

          {/* 5e. Sign out button directly below Profile */}
          <button
            onClick={logout}
            className="nav-item"
            style={{ color: "rgba(248, 113, 113, 0.85)", marginBottom: "0.25rem" }}
          >
            <LogOut size={16} />
            <span>Sign out</span>
          </button>

          {/* Settings Item */}
          <Link
            href="/settings"
            className={`nav-item ${pathname === "/settings" ? "active" : ""}`}
          >
            <Settings size={17} strokeWidth={pathname === "/settings" ? 2.2 : 1.8} />
            <span style={{ flex: 1 }}>Settings</span>
            {pathname === "/settings" && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
          </Link>
        </nav>
      </aside>

      {/* Modal render */}
      {showCreateModal && (
        <SidebarCreateMeetingModal
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreated}
        />
      )}
    </>
  );
}
